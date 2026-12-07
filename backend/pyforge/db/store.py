"""Lightweight SQLite store for recent workspaces and local preferences."""

from __future__ import annotations

import json
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from pyforge.schemas import (
    LspServerConfig,
    RecentWorkspace,
    RunConfig,
    UserSettings,
    WorkspaceSessionState,
)


def default_lsp_servers() -> list[LspServerConfig]:
    return [
        LspServerConfig(
            language="python",
            command="basedpyright-langserver",
            args=["--stdio"],
            extensions=[".py", ".pyi"],
            enabled=True,
            builtin=True,
        ),
        LspServerConfig(
            language="typescript",
            command="typescript-language-server",
            args=["--stdio"],
            extensions=[".ts", ".tsx", ".js", ".jsx"],
            enabled=True,
            builtin=True,
        ),
        LspServerConfig(
            language="rust",
            command="rust-analyzer",
            args=[],
            extensions=[".rs"],
            enabled=True,
            builtin=True,
        ),
        LspServerConfig(
            language="go",
            command="gopls",
            args=[],
            extensions=[".go"],
            enabled=True,
            builtin=True,
        ),
        LspServerConfig(
            language="cpp",
            command="clangd",
            args=[],
            extensions=[".c", ".cpp", ".cc", ".h", ".hpp"],
            enabled=True,
            builtin=True,
        ),
    ]


class StateStore:
    """Manages PyForge's local SQLite state database."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout=5000")
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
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
                CREATE TABLE IF NOT EXISTS user_settings (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    payload_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS workspace_sessions (
                    workspace_path TEXT PRIMARY KEY,
                    session_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS lsp_servers (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    payload_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS run_configs (
                    workspace_path TEXT NOT NULL,
                    id TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    PRIMARY KEY (workspace_path, id)
                );
                CREATE TABLE IF NOT EXISTS git_accounts (
                    provider TEXT PRIMARY KEY,
                    base_url TEXT NOT NULL,
                    username TEXT NOT NULL,
                    name TEXT NOT NULL,
                    avatar_url TEXT NOT NULL,
                    token TEXT NOT NULL,
                    updated_at REAL NOT NULL
                );
                CREATE TABLE IF NOT EXISTS db_connections (
                    id TEXT PRIMARY KEY,
                    workspace_path TEXT NOT NULL,
                    name TEXT NOT NULL,
                    dsn TEXT NOT NULL,
                    ssl_mode TEXT NOT NULL,
                    updated_at REAL NOT NULL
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

    def get_user_settings(self) -> UserSettings:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT payload_json FROM user_settings WHERE id = 1"
            ).fetchone()
        if not row:
            return UserSettings()
        try:
            return UserSettings.model_validate_json(row["payload_json"])
        except Exception:
            return UserSettings()

    def save_user_settings(self, settings: UserSettings) -> UserSettings:
        payload = settings.model_dump_json()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO user_settings (id, payload_json)
                VALUES (1, ?)
                ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json
                """,
                (payload,),
            )
        return settings

    def get_lsp_servers(self) -> list[LspServerConfig]:
        with self._connect() as conn:
            row = conn.execute("SELECT payload_json FROM lsp_servers WHERE id = 1").fetchone()
        if not row:
            return default_lsp_servers()
        try:
            raw = json.loads(row["payload_json"])
            if not isinstance(raw, list):
                return default_lsp_servers()
            parsed = [LspServerConfig.model_validate(item) for item in raw]
            return parsed if parsed else default_lsp_servers()
        except Exception:
            return default_lsp_servers()

    def save_lsp_servers(self, servers: list[LspServerConfig]) -> list[LspServerConfig]:
        payload = json.dumps([s.model_dump() for s in servers])
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO lsp_servers (id, payload_json)
                VALUES (1, ?)
                ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json
                """,
                (payload,),
            )
        return servers

    def get_workspace_session(self, workspace_path: Path) -> WorkspaceSessionState:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT session_json FROM workspace_sessions WHERE workspace_path = ?",
                (str(workspace_path.resolve()),),
            ).fetchone()
        if not row:
            return WorkspaceSessionState()
        try:
            return WorkspaceSessionState.model_validate_json(row["session_json"])
        except Exception:
            return WorkspaceSessionState()

    def save_workspace_session(
        self,
        workspace_path: Path,
        session: WorkspaceSessionState,
    ) -> WorkspaceSessionState:
        payload = json.dumps(session.model_dump())
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO workspace_sessions (workspace_path, session_json)
                VALUES (?, ?)
                ON CONFLICT(workspace_path) DO UPDATE SET session_json = excluded.session_json
                """,
                (str(workspace_path.resolve()), payload),
            )
        return session

    def list_run_configs(self, workspace_path: Path) -> list[RunConfig]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT payload_json FROM run_configs WHERE workspace_path = ? ORDER BY rowid ASC",
                (str(workspace_path.resolve()),),
            ).fetchall()
        configs: list[RunConfig] = []
        for row in rows:
            try:
                configs.append(RunConfig.model_validate_json(row["payload_json"]))
            except Exception:
                continue
        return configs

    def save_run_config(self, workspace_path: Path, config: RunConfig) -> RunConfig:
        payload = json.dumps(config.model_dump())
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO run_configs (workspace_path, id, payload_json)
                VALUES (?, ?, ?)
                ON CONFLICT(workspace_path, id) DO UPDATE SET payload_json = excluded.payload_json
                """,
                (str(workspace_path.resolve()), config.id, payload),
            )
        return config

    def delete_run_config(self, workspace_path: Path, config_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM run_configs WHERE workspace_path = ? AND id = ?",
                (str(workspace_path.resolve()), config_id),
            )
            return cur.rowcount > 0

    def upsert_git_account(
        self,
        provider: str,
        base_url: str,
        username: str,
        name: str,
        avatar_url: str,
        token: str,
    ) -> None:
        import time

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO git_accounts (
                    provider, base_url, username, name, avatar_url, token, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(provider) DO UPDATE SET
                    base_url = excluded.base_url,
                    username = excluded.username,
                    name = excluded.name,
                    avatar_url = excluded.avatar_url,
                    token = excluded.token,
                    updated_at = excluded.updated_at
                """,
                (provider, base_url, username, name, avatar_url, token, time.time()),
            )

    def get_git_account(self, provider: str) -> dict[str, str] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT provider, base_url, username, name, avatar_url, token "
                "FROM git_accounts WHERE provider = ?",
                (provider,),
            ).fetchone()
        if not row:
            return None
        return {
            "provider": str(row["provider"]),
            "base_url": str(row["base_url"]),
            "username": str(row["username"]),
            "name": str(row["name"]),
            "avatar_url": str(row["avatar_url"]),
            "token": str(row["token"]),
        }

    def list_git_accounts(self) -> list[dict[str, str]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT provider, base_url, username, name, avatar_url "
                "FROM git_accounts ORDER BY provider"
            ).fetchall()
        return [
            {
                "provider": str(r["provider"]),
                "base_url": str(r["base_url"]),
                "username": str(r["username"]),
                "name": str(r["name"]),
                "avatar_url": str(r["avatar_url"]),
            }
            for r in rows
        ]

    def delete_git_account(self, provider: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM git_accounts WHERE provider = ?", (provider,))
            return cur.rowcount > 0

    def list_db_connections(self, workspace_path: Path) -> list[dict[str, str]]:
        key = str(workspace_path.resolve())
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, name, dsn, ssl_mode FROM db_connections "
                "WHERE workspace_path = ? ORDER BY updated_at DESC",
                (key,),
            ).fetchall()
        return [
            {
                "id": str(r["id"]),
                "name": str(r["name"]),
                "dsn": str(r["dsn"]),
                "ssl_mode": str(r["ssl_mode"]),
            }
            for r in rows
        ]

    def upsert_db_connection(
        self,
        workspace_path: Path,
        conn_id: str,
        name: str,
        dsn: str,
        ssl_mode: str,
    ) -> None:
        key = str(workspace_path.resolve())
        now = datetime.now(UTC).timestamp()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO db_connections(id, workspace_path, name, dsn, ssl_mode, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name,
                    dsn = excluded.dsn,
                    ssl_mode = excluded.ssl_mode,
                    updated_at = excluded.updated_at
                """,
                (conn_id, key, name, dsn, ssl_mode, now),
            )

    def get_db_connection(self, workspace_path: Path, conn_id: str) -> dict[str, str] | None:
        key = str(workspace_path.resolve())
        with self._connect() as conn:
            row = conn.execute(
                "SELECT id, name, dsn, ssl_mode FROM db_connections "
                "WHERE workspace_path = ? AND id = ?",
                (key, conn_id),
            ).fetchone()
        if not row:
            return None
        return {
            "id": str(row["id"]),
            "name": str(row["name"]),
            "dsn": str(row["dsn"]),
            "ssl_mode": str(row["ssl_mode"]),
        }

    def delete_db_connection(self, workspace_path: Path, conn_id: str) -> bool:
        key = str(workspace_path.resolve())
        with self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM db_connections WHERE workspace_path = ? AND id = ?",
                (key, conn_id),
            )
            return cur.rowcount > 0
