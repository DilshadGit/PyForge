"""Generic Language Server Protocol (LSP) subprocess manager and JSON-RPC router."""

from __future__ import annotations

import asyncio
import contextlib
import json
import shutil
import sys
from pathlib import Path
from typing import Any

from pyforge.schemas import LspServerConfig, LspServerStatusInfo, LspStatusResponse


def _find_basedpyright() -> list[str] | None:
    sibling = Path(sys.executable).parent / "basedpyright-langserver"
    if sibling.exists():
        return [str(sibling), "--stdio"]
    found = shutil.which("basedpyright-langserver")
    if found:
        return [found, "--stdio"]
    return None


class LspServerUnavailableError(RuntimeError):
    """Raised when the requested language server binary is not installed."""


class LspSession:
    """Manages one stdio LSP server process and multiplexes JSON-RPC messages."""

    def __init__(
        self,
        language: str,
        command: list[str],
        workspace_root: Path,
        python_path: str | None = None,
    ) -> None:
        self.language = language
        self.command = command
        self.workspace_root = workspace_root.resolve()
        self.root_uri = self.workspace_root.as_uri()
        self.python_path = python_path or sys.executable

        self._process: asyncio.subprocess.Process | None = None
        self._reader_task: asyncio.Task[None] | None = None
        self._write_lock = asyncio.Lock()
        self._next_id = 1
        self._pending: dict[int, asyncio.Future[dict[str, Any]]] = {}
        self._subscribers: set[asyncio.Queue[dict[str, Any]]] = set()
        self._started = False

    @property
    def is_running(self) -> bool:
        return (
            self._started
            and self._process is not None
            and self._process.returncode is None
        )

    def subscribe(self) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=512)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[dict[str, Any]]) -> None:
        self._subscribers.discard(queue)

    async def start(self) -> None:
        if self.is_running:
            return

        self._process = await asyncio.create_subprocess_exec(
            *self.command,
            cwd=str(self.workspace_root),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        self._reader_task = asyncio.create_task(
            self._read_loop(),
            name=f"pyforge-lsp-{self.language}",
        )

        init_params: dict[str, Any] = {
            "processId": None,
            "clientInfo": {"name": "PyForge", "version": "0.1.0"},
            "rootUri": self.root_uri,
            "workspaceFolders": [
                {"uri": self.root_uri, "name": self.workspace_root.name},
            ],
            "capabilities": {
                "workspace": {"configuration": True, "didChangeConfiguration": {}},
                "textDocument": {
                    "synchronization": {
                        "didSave": True,
                        "willSave": False,
                        "dynamicRegistration": False,
                    },
                    "completion": {
                        "completionItem": {
                            "snippetSupport": False,
                            "documentationFormat": ["markdown", "plaintext"],
                        },
                    },
                    "hover": {"contentFormat": ["markdown", "plaintext"]},
                    "definition": {"linkSupport": False},
                    "references": {"dynamicRegistration": False},
                    "rename": {"dynamicRegistration": False, "prepareSupport": True},
                    "publishDiagnostics": {},
                },
            },
        }
        await self.send_request("initialize", init_params, timeout=20.0)
        await self.send_notification("initialized", {})
        if self.language == "python":
            await self.update_python_path(self.python_path)
        self._started = True

    async def update_python_path(self, python_path: str) -> None:
        self.python_path = python_path
        if self._process is None or self._process.returncode is not None:
            return
        await self.send_notification(
            "workspace/didChangeConfiguration",
            {"settings": self._python_settings()},
        )

    def _python_settings(self) -> dict[str, Any]:
        return {
            "python": {
                "pythonPath": self.python_path,
                "analysis": {
                    "autoSearchPaths": True,
                    "useLibraryCodeForTypes": True,
                    "diagnosticMode": "openFilesOnly",
                },
            },
            "basedpyright": {
                "analysis": {
                    "autoSearchPaths": True,
                    "useLibraryCodeForTypes": True,
                    "diagnosticMode": "openFilesOnly",
                    "typeCheckingMode": "standard",
                }
            },
        }

    async def _write_message(self, payload: dict[str, Any]) -> None:
        if self._process is None or self._process.stdin is None:
            raise RuntimeError("LSP process is not running")
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        header = f"Content-Length: {len(body)}\r\n\r\n".encode("ascii")
        async with self._write_lock:
            self._process.stdin.write(header + body)
            await self._process.stdin.drain()

    async def send_notification(self, method: str, params: dict[str, Any] | None = None) -> None:
        msg: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            msg["params"] = params
        await self._write_message(msg)

    async def send_request(
        self,
        method: str,
        params: dict[str, Any] | None = None,
        timeout: float = 15.0,
    ) -> dict[str, Any]:
        req_id = self._next_id
        self._next_id += 1
        loop = asyncio.get_running_loop()
        future: asyncio.Future[dict[str, Any]] = loop.create_future()
        self._pending[req_id] = future

        msg: dict[str, Any] = {"jsonrpc": "2.0", "id": req_id, "method": method}
        if params is not None:
            msg["params"] = params

        try:
            await self._write_message(msg)
            return await asyncio.wait_for(future, timeout=timeout)
        finally:
            self._pending.pop(req_id, None)

    async def stop(self) -> None:
        self._started = False
        if self._process is not None and self._process.returncode is None:
            with contextlib.suppress(Exception):
                await self.send_request("shutdown", None, timeout=2.0)
                await self.send_notification("exit", None)
            try:
                await asyncio.wait_for(self._process.wait(), timeout=2.0)
            except TimeoutError:
                self._process.terminate()
                with contextlib.suppress(TimeoutError):
                    await asyncio.wait_for(self._process.wait(), timeout=2.0)
                if self._process.returncode is None:
                    self._process.kill()
                    await self._process.wait()

        if self._reader_task is not None and not self._reader_task.done():
            self._reader_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._reader_task

        for future in self._pending.values():
            if not future.done():
                future.set_exception(RuntimeError("LSP session stopped"))
        self._pending.clear()
        self._subscribers.clear()
        self._process = None
        self._reader_task = None

    async def _read_loop(self) -> None:
        assert self._process is not None and self._process.stdout is not None
        reader = self._process.stdout

        try:
            while True:
                content_length = 0
                while True:
                    line = await reader.readline()
                    if not line:
                        return
                    if line in (b"\r\n", b"\n"):
                        break
                    decoded = line.decode("ascii", errors="ignore").strip()
                    if decoded.lower().startswith("content-length:"):
                        with contextlib.suppress(ValueError):
                            content_length = int(decoded.split(":", 1)[1].strip())

                if content_length <= 0:
                    continue

                raw_body = await reader.readexactly(content_length)
                try:
                    message: dict[str, Any] = json.loads(raw_body.decode("utf-8"))
                except json.JSONDecodeError:
                    continue

                await self._dispatch(message)
        except (asyncio.IncompleteReadError, asyncio.CancelledError):
            return

    async def _dispatch(self, message: dict[str, Any]) -> None:
        has_id = "id" in message
        has_method = "method" in message

        # Response to one of our requests
        if has_id and not has_method:
            msg_id = message["id"]
            if isinstance(msg_id, int) and msg_id in self._pending:
                fut = self._pending[msg_id]
                if not fut.done():
                    fut.set_result(message)
            return

        # Server-initiated request (must answer so server doesn't block)
        if has_id and has_method:
            method = str(message["method"])
            req_id = message["id"]
            if method == "workspace/configuration":
                items = (message.get("params") or {}).get("items") or []
                settings = self._python_settings()
                result: list[Any] = []
                for item in items:
                    section = item.get("section") if isinstance(item, dict) else None
                    if section == "python":
                        result.append(settings["python"])
                    elif section == "basedpyright":
                        result.append(settings["basedpyright"])
                    elif section == "python.analysis":
                        result.append(settings["python"]["analysis"])
                    elif section == "basedpyright.analysis":
                        result.append(settings["basedpyright"]["analysis"])
                    else:
                        result.append(settings)
                await self._write_message({"jsonrpc": "2.0", "id": req_id, "result": result})
            else:
                await self._write_message({"jsonrpc": "2.0", "id": req_id, "result": None})
            return

        # Server notification -> fan out to connected WebSocket clients
        for queue in list(self._subscribers):
            if queue.full():
                with contextlib.suppress(asyncio.QueueEmpty):
                    queue.get_nowait()
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(message)


class LspManager:
    """Coordinates language server sessions for the active PyForge workspace."""

    def __init__(self, initial_configs: list[LspServerConfig] | None = None) -> None:
        self._sessions: dict[str, LspSession] = {}
        self._configs: dict[str, LspServerConfig] = {}
        self._lock = asyncio.Lock()
        if initial_configs:
            self.set_configs(initial_configs)

    def set_configs(self, configs: list[LspServerConfig]) -> None:
        self._configs = {cfg.language.strip().lower(): cfg for cfg in configs}

    def _get_config(self, language: str) -> LspServerConfig | None:
        return self._configs.get(language.strip().lower())

    def _resolve_command(self, cfg: LspServerConfig) -> list[str] | None:
        if cfg.language == "python" and cfg.command == "basedpyright-langserver":
            found = _find_basedpyright()
            if found is None:
                return None
            return [found[0], *(cfg.args if cfg.args else ["--stdio"])]

        exe = shutil.which(cfg.command)
        if exe is None:
            candidate = Path(cfg.command)
            if candidate.is_file():
                exe = str(candidate)
        if exe is None:
            return None
        return [exe, *cfg.args]

    def list_server_statuses(self) -> list[LspServerStatusInfo]:
        result: list[LspServerStatusInfo] = []
        for lang, cfg in self._configs.items():
            session = self._sessions.get(lang)
            cmd = self._resolve_command(cfg)
            result.append(
                LspServerStatusInfo(
                    **cfg.model_dump(),
                    available=cmd is not None,
                    running=session.is_running if session else False,
                )
            )
        return result

    async def reload_configs(self, configs: list[LspServerConfig]) -> None:
        async with self._lock:
            self.set_configs(configs)
            for lang in list(self._sessions):
                cfg = self._configs.get(lang)
                if cfg is None or not cfg.enabled:
                    session = self._sessions.pop(lang)
                    await session.stop()

    def status(
        self,
        language: str = "python",
        workspace_root: Path | None = None,
        python_path: str | None = None,
    ) -> LspStatusResponse:
        lang = language.strip().lower()
        cfg = self._get_config(lang)
        if cfg is None and lang == "python":
            cfg = LspServerConfig(
                language="python",
                command="basedpyright-langserver",
                args=["--stdio"],
                extensions=[".py", ".pyi"],
                enabled=True,
                builtin=True,
            )
        cmd = self._resolve_command(cfg) if (cfg and cfg.enabled) else None
        session = self._sessions.get(lang)
        return LspStatusResponse(
            language=lang,
            server=cfg.command if cfg else lang,
            available=cmd is not None,
            running=session.is_running if session else False,
            root_uri=session.root_uri
            if session
            else (workspace_root.resolve().as_uri() if workspace_root else None),
            python_path=session.python_path if session else python_path,
        )

    async def get_or_start(
        self,
        language: str,
        workspace_root: Path,
        python_path: str | None = None,
    ) -> LspSession:
        lang = language.strip().lower()
        async with self._lock:
            resolved = workspace_root.resolve()
            existing = self._sessions.get(lang)
            if existing is not None:
                if existing.is_running and existing.workspace_root == resolved:
                    if lang == "python" and python_path and existing.python_path != python_path:
                        await existing.update_python_path(python_path)
                    return existing
                await existing.stop()
                self._sessions.pop(lang, None)

            cfg = self._get_config(lang)
            if cfg is None and lang == "python":
                cfg = LspServerConfig(
                    language="python",
                    command="basedpyright-langserver",
                    args=["--stdio"],
                    extensions=[".py", ".pyi"],
                    enabled=True,
                    builtin=True,
                )
            if cfg is None:
                raise LspServerUnavailableError(f"No LSP server configured for language: {lang}")
            if not cfg.enabled:
                raise LspServerUnavailableError(f"LSP server for '{lang}' is disabled")

            cmd = self._resolve_command(cfg)
            if cmd is None:
                raise LspServerUnavailableError(
                    f"Language server '{cfg.command}' for '{lang}' is not installed or not on PATH"
                )

            session = LspSession(
                language=lang,
                command=cmd,
                workspace_root=resolved,
                python_path=python_path,
            )
            await session.start()
            self._sessions[lang] = session
            return session

    async def notify_python_env_changed(self, python_path: str) -> None:
        async with self._lock:
            session = self._sessions.get("python")
            if session is not None and session.is_running:
                await session.update_python_path(python_path)

    async def reset_workspace(self) -> None:
        await self.shutdown()

    async def shutdown(self) -> None:
        async with self._lock:
            for session in list(self._sessions.values()):
                await session.stop()
            self._sessions.clear()
