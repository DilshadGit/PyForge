"""Async Python script and pytest execution manager with live WebSocket streaming."""

from __future__ import annotations

import asyncio
import contextlib
import os
import uuid
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

from pyforge.schemas import RunSessionInfo, RunStartRequest
from pyforge.services.env_loader import load_workspace_env
from pyforge.services.fs_service import FileSystemService

MAX_RUN_HISTORY = 2000
MAX_RUN_SESSIONS = 20


@dataclass
class _RunSession:
    run_id: str
    mode: str
    target: str
    command: list[str]
    env: dict[str, str] | None = None
    status: Literal["running", "finished", "stopped", "error"] = "running"
    exit_code: int | None = None
    process: asyncio.subprocess.Process | None = None
    history: deque[dict[str, Any]] = field(default_factory=lambda: deque(maxlen=MAX_RUN_HISTORY))
    subscribers: set[asyncio.Queue[dict[str, Any] | None]] = field(default_factory=set)
    task: asyncio.Task[None] | None = None

    def to_info(self) -> RunSessionInfo:
        return RunSessionInfo(
            run_id=self.run_id,
            mode=self.mode,
            target=self.target,
            command=self.command,
            status=self.status,
            exit_code=self.exit_code,
        )


class RunService:
    """Runs Python files, modules, and pytest targets asynchronously."""

    def __init__(self, fs_service: FileSystemService) -> None:
        self._fs_service = fs_service
        self._sessions: dict[str, _RunSession] = {}

    async def start(
        self,
        workspace_root: Path,
        python_executable: str,
        request: RunStartRequest,
    ) -> RunSessionInfo:
        run_id = uuid.uuid4().hex[:12]
        cwd = (
            self._fs_service.resolve_safe(workspace_root, request.cwd)
            if request.cwd
            else workspace_root.resolve()
        )

        if request.mode == "file":
            script_path = self._fs_service.resolve_safe(workspace_root, request.target)
            command = [python_executable, "-u", str(script_path), *request.args]
        elif request.mode == "module":
            command = [python_executable, "-u", "-m", request.target, *request.args]
        else:
            target_path = self._fs_service.resolve_safe(workspace_root, request.target)
            command = [python_executable, "-u", "-m", "pytest", str(target_path), *request.args]

        extra_env = load_workspace_env(self._fs_service, workspace_root, request.env_file)
        proc_env: dict[str, str] | None = None
        if extra_env:
            proc_env = os.environ.copy()
            proc_env.update(extra_env)

        session = _RunSession(
            run_id=run_id,
            mode=request.mode,
            target=request.target,
            command=command,
            env=proc_env,
        )
        self._prune_sessions()
        self._sessions[run_id] = session
        session.task = asyncio.create_task(
            self._execute(session, cwd),
            name=f"pyforge-run-{run_id}",
        )
        return session.to_info()

    async def stop(self, run_id: str) -> RunSessionInfo:
        session = self._sessions.get(run_id)
        if session is None:
            raise KeyError(f"Run session not found: {run_id}")
        if session.process is not None and session.process.returncode is None:
            session.status = "stopped"
            session.process.terminate()
            try:
                await asyncio.wait_for(session.process.wait(), timeout=2.0)
            except TimeoutError:
                session.process.kill()
                await session.process.wait()
        return session.to_info()

    def list_sessions(self) -> list[RunSessionInfo]:
        return [session.to_info() for session in self._sessions.values()]

    def _prune_sessions(self) -> None:
        if len(self._sessions) < MAX_RUN_SESSIONS:
            return
        for rid, sess in list(self._sessions.items()):
            if sess.status != "running":
                self._sessions.pop(rid, None)
                if len(self._sessions) < MAX_RUN_SESSIONS:
                    break

    def subscribe(
        self,
        run_id: str,
    ) -> tuple[list[dict[str, Any]], asyncio.Queue[dict[str, Any] | None], bool]:
        session = self._sessions.get(run_id)
        if session is None:
            raise KeyError(f"Run session not found: {run_id}")
        queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue(maxsize=512)
        is_done = session.status != "running"
        if not is_done:
            session.subscribers.add(queue)
        return list(session.history), queue, is_done

    def unsubscribe(self, run_id: str, queue: asyncio.Queue[dict[str, Any] | None]) -> None:
        session = self._sessions.get(run_id)
        if session is not None:
            session.subscribers.discard(queue)

    async def shutdown(self) -> None:
        for run_id, session in list(self._sessions.items()):
            if session.status == "running":
                with contextlib.suppress(KeyError, OSError):
                    await self.stop(run_id)
            if session.task is not None and not session.task.done():
                session.task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await session.task

    async def _emit(self, session: _RunSession, event: dict[str, Any]) -> None:
        session.history.append(event)
        for queue in list(session.subscribers):
            if queue.full():
                with contextlib.suppress(asyncio.QueueEmpty):
                    queue.get_nowait()
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(event)

    async def _close_subscribers(self, session: _RunSession) -> None:
        for queue in list(session.subscribers):
            if queue.full():
                with contextlib.suppress(asyncio.QueueEmpty):
                    queue.get_nowait()
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(None)
        session.subscribers.clear()

    async def _stream_pipe(
        self,
        session: _RunSession,
        stream: asyncio.StreamReader | None,
        channel: Literal["stdout", "stderr"],
    ) -> None:
        if stream is None:
            return
        while True:
            chunk = await stream.readline()
            if not chunk:
                break
            await self._emit(
                session,
                {
                    "type": "output",
                    "stream": channel,
                    "data": chunk.decode("utf-8", errors="replace"),
                },
            )

    async def _execute(self, session: _RunSession, cwd: Path) -> None:
        try:
            proc = await asyncio.create_subprocess_exec(
                *session.command,
                cwd=str(cwd),
                env=session.env,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            session.process = proc
            await asyncio.gather(
                self._stream_pipe(session, proc.stdout, "stdout"),
                self._stream_pipe(session, proc.stderr, "stderr"),
            )
            exit_code = await proc.wait()
            session.exit_code = exit_code
            if session.status != "stopped":
                session.status = "finished"
            await self._emit(
                session,
                {
                    "type": "exit",
                    "status": session.status,
                    "exit_code": exit_code,
                },
            )
        except Exception as exc:
            session.status = "error"
            await self._emit(session, {"type": "error", "message": str(exc)})
        finally:
            await self._close_subscribers(session)
