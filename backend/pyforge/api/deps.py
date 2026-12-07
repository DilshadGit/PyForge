"""Application state container and local session authentication."""

from __future__ import annotations

import secrets
from pathlib import Path

from fastapi import Depends, HTTPException, Request, WebSocket, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from pyforge.config import Settings
from pyforge.db.store import StateStore
from pyforge.services.dap_manager import DapManager
from pyforge.services.db_service import DbService
from pyforge.services.diagnostics_service import CrashLogService, UpdateCheckService
from pyforge.services.env_service import EnvironmentService
from pyforge.services.fs_service import FileSystemService
from pyforge.services.git_accounts_service import GitAccountsService
from pyforge.services.git_service import GitService
from pyforge.services.lsp_manager import LspManager
from pyforge.services.plugin_service import PluginService
from pyforge.services.project_scaffold_service import ProjectScaffoldService
from pyforge.services.pty_service import PtyService
from pyforge.services.ruff_service import RuffService
from pyforge.services.run_service import RunService
from pyforge.services.scratchpad_service import ScratchpadService
from pyforge.services.search_service import SearchService
from pyforge.services.test_explorer_service import TestExplorerService
from pyforge.services.watcher import EventHub, WorkspaceWatcher

_bearer = HTTPBearer(auto_error=False)


class AppState:
    """Holds singleton service instances bound to a FastAPI app instance."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.store = StateStore(settings.data_dir / "pyforge.sqlite3")
        self.fs = FileSystemService()
        self.db = DbService(self.fs)
        self.events = EventHub()
        self.watcher = WorkspaceWatcher(self.events)
        self.envs = EnvironmentService()
        self.scaffold = ProjectScaffoldService()
        self.runner = RunService(self.fs)
        self.test_explorer = TestExplorerService(self.fs)
        self.ruff = RuffService(self.fs)
        self.search = SearchService()
        self.lsp = LspManager(self.store.get_lsp_servers())
        self.pty = PtyService(self.fs)
        self.dap = DapManager(self.fs)
        self.git = GitService(self.fs)
        self.git_accounts = GitAccountsService(self.store, self.git)
        self.scratchpad = ScratchpadService()
        self.crashes = CrashLogService(settings.data_dir / "crashes.jsonl")
        self.updates = UpdateCheckService()
        self.plugins = PluginService(self.store)
        self.plugins.reload()
        self.workspace_root: Path | None = None
        self.active_env: str | None = None

    async def shutdown(self) -> None:
        await self.watcher.stop()
        await self.runner.shutdown()
        await self.lsp.shutdown()
        await self.pty.shutdown()
        await self.dap.shutdown()
        await self.scratchpad.shutdown()


def get_state(request: Request) -> AppState:
    return request.app.state.pyforge  # type: ignore[no-any-return]


def require_workspace(state: AppState = Depends(get_state)) -> Path:
    if state.workspace_root is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No workspace is currently open",
        )
    return state.workspace_root


def verify_token(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> None:
    expected = get_state(request).settings.token
    if not expected:
        return
    if credentials is None or not secrets.compare_digest(credentials.credentials, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing session token",
        )


def verify_ws_token(websocket: WebSocket, state: AppState) -> bool:
    expected = state.settings.token
    if not expected:
        return True
    provided = websocket.query_params.get("token", "")
    return bool(provided) and secrets.compare_digest(provided, expected)
