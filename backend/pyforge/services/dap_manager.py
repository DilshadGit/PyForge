"""Debug Adapter Protocol (DAP) client managing debugpy.adapter sessions."""

from __future__ import annotations

import asyncio
import contextlib
import json
import sys
import uuid
from collections import deque
from pathlib import Path
from typing import Any, Literal

from pyforge.schemas import (
    DebugBreakpointSpec,
    DebugEvaluateResponse,
    DebugScope,
    DebugSessionInfo,
    DebugStackFrame,
    DebugStartRequest,
    DebugVariable,
)
from pyforge.services.env_loader import load_workspace_env
from pyforge.services.fs_service import FileSystemService

MAX_DAP_HISTORY = 2000
MAX_DAP_SESSIONS = 20


class DapSession:
    """Manages one debugpy.adapter stdio DAP session for a Python target."""

    def __init__(
        self,
        session_id: str,
        workspace_root: Path,
        target_rel: str,
        target_abs: Path,
        cwd: Path,
        python_path: str,
        args: list[str],
        breakpoints: dict[Path, list[int | DebugBreakpointSpec]],
        stop_on_entry: bool,
        just_my_code: bool,
        extra_env: dict[str, str] | None = None,
    ) -> None:
        self.session_id = session_id
        self.workspace_root = workspace_root.resolve()
        self.target_rel = target_rel
        self.target_abs = target_abs
        self.cwd = cwd
        self.python_path = python_path
        self.args = args
        self.initial_breakpoints = breakpoints
        self.stop_on_entry = stop_on_entry
        self.just_my_code = just_my_code
        self.extra_env = extra_env or {}

        self.status: Literal["starting", "running", "paused", "terminated", "error"] = "starting"
        self.thread_id: int | None = None
        self.exit_code: int | None = None
        self.frames: list[DebugStackFrame] = []

        self._process: asyncio.subprocess.Process | None = None
        self._reader_task: asyncio.Task[None] | None = None
        self._write_lock = asyncio.Lock()
        self._seq = 1
        self._pending: dict[int, asyncio.Future[dict[str, Any]]] = {}
        self._initialized_event = asyncio.Event()
        self._history: deque[dict[str, Any]] = deque(maxlen=MAX_DAP_HISTORY)
        self._subscribers: set[asyncio.Queue[dict[str, Any] | None]] = set()
        self._bg_tasks: set[asyncio.Task[None]] = set()

    def to_info(self) -> DebugSessionInfo:
        return DebugSessionInfo(
            session_id=self.session_id,
            target=self.target_rel,
            python_path=self.python_path,
            status=self.status,
            thread_id=self.thread_id,
            exit_code=self.exit_code,
            top_frame=self.frames[0] if self.frames else None,
        )

    def _to_rel_path(self, raw_path: str | None) -> str | None:
        if not raw_path:
            return None
        try:
            return Path(raw_path).resolve().relative_to(self.workspace_root).as_posix()
        except ValueError:
            return None

    async def start(self) -> None:
        self._process = await asyncio.create_subprocess_exec(
            sys.executable,
            "-m",
            "debugpy.adapter",
            cwd=str(self.cwd),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        self._reader_task = asyncio.create_task(
            self._read_loop(),
            name=f"pyforge-dap-{self.session_id}",
        )

        try:
            await self._send_request(
                "initialize",
                {
                    "clientID": "pyforge",
                    "clientName": "PyForge",
                    "adapterID": "python",
                    "linesStartAt1": True,
                    "columnsStartAt1": True,
                    "pathFormat": "path",
                    "supportsVariableType": True,
                    "supportsRunInTerminalRequest": False,
                },
                timeout=15.0,
            )

            launch_args: dict[str, Any] = {
                "name": f"PyForge: {self.target_rel}",
                "type": "python",
                "request": "launch",
                "program": str(self.target_abs),
                "cwd": str(self.cwd),
                "python": [self.python_path],
                "args": self.args,
                "console": "internalConsole",
                "redirectOutput": True,
                "stopOnEntry": self.stop_on_entry,
                "justMyCode": self.just_my_code,
            }
            if self.extra_env:
                launch_args["env"] = self.extra_env

            launch_task = asyncio.create_task(
                self._send_request("launch", launch_args, timeout=20.0),
            )
            try:
                await asyncio.wait_for(self._initialized_event.wait(), timeout=15.0)

                for abs_path, lines in self.initial_breakpoints.items():
                    if lines:
                        await self.set_breakpoints(abs_path, lines)

                await self._send_request("configurationDone", {}, timeout=10.0)
                await launch_task
            except Exception:
                if not launch_task.done():
                    launch_task.cancel()
                with contextlib.suppress(Exception):
                    await launch_task
                raise
            if self.status == "starting":
                self.status = "running"
        except Exception as exc:
            self.status = "error"
            await self._emit({"type": "error", "message": str(exc)})
            await self.stop()
            raise

    async def _write_message(self, payload: dict[str, Any]) -> None:
        if self._process is None or self._process.stdin is None:
            raise RuntimeError("DAP adapter process is not running")
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        header = f"Content-Length: {len(body)}\r\n\r\n".encode("ascii")
        async with self._write_lock:
            self._process.stdin.write(header + body)
            await self._process.stdin.drain()

    async def _send_request(
        self,
        command: str,
        arguments: dict[str, Any] | None = None,
        timeout: float = 12.0,
    ) -> dict[str, Any]:
        req_seq = self._seq
        self._seq += 1
        loop = asyncio.get_running_loop()
        future: asyncio.Future[dict[str, Any]] = loop.create_future()
        self._pending[req_seq] = future

        msg: dict[str, Any] = {"seq": req_seq, "type": "request", "command": command}
        if arguments is not None:
            msg["arguments"] = arguments

        try:
            await self._write_message(msg)
            resp = await asyncio.wait_for(future, timeout=timeout)
            if not resp.get("success", False):
                raise RuntimeError(str(resp.get("message") or f"DAP '{command}' failed"))
            return resp
        finally:
            self._pending.pop(req_seq, None)

    async def set_breakpoints(
        self,
        abs_path: Path,
        specs: list[int | DebugBreakpointSpec],
    ) -> list[int]:
        by_line: dict[int, DebugBreakpointSpec] = {}
        for item in specs:
            spec = (
                item
                if isinstance(item, DebugBreakpointSpec)
                else DebugBreakpointSpec(line=item)
            )
            if spec.line >= 1:
                by_line[spec.line] = spec

        dap_bps: list[dict[str, Any]] = []
        for line in sorted(by_line):
            spec = by_line[line]
            entry: dict[str, Any] = {"line": spec.line}
            if spec.condition and spec.condition.strip():
                entry["condition"] = spec.condition.strip()
            if spec.log_message and spec.log_message.strip():
                entry["logMessage"] = spec.log_message.strip()
            dap_bps.append(entry)

        resp = await self._send_request(
            "setBreakpoints",
            {
                "source": {"path": str(abs_path.resolve())},
                "breakpoints": dap_bps,
                "sourceModified": False,
            },
        )
        body = resp.get("body") or {}
        verified: list[int] = []
        for bp in body.get("breakpoints") or []:
            if isinstance(bp, dict) and bp.get("verified") and isinstance(bp.get("line"), int):
                verified.append(bp["line"])
        return verified

    async def perform_action(
        self,
        action: Literal["continue", "next", "stepIn", "stepOut", "pause", "stop"],
    ) -> DebugSessionInfo:
        if action == "stop":
            await self.stop()
            return self.to_info()

        tid = self.thread_id or 1
        if action == "continue":
            await self._send_request("continue", {"threadId": tid})
            self.status = "running"
            self.frames = []
        elif action == "next":
            await self._send_request("next", {"threadId": tid})
            self.status = "running"
        elif action == "stepIn":
            await self._send_request("stepIn", {"threadId": tid})
            self.status = "running"
        elif action == "stepOut":
            await self._send_request("stepOut", {"threadId": tid})
            self.status = "running"
        elif action == "pause":
            await self._send_request("pause", {"threadId": tid})
        return self.to_info()

    async def fetch_stack(self, thread_id: int | None = None) -> list[DebugStackFrame]:
        tid = thread_id or self.thread_id or 1
        resp = await self._send_request(
            "stackTrace",
            {"threadId": tid, "startFrame": 0, "levels": 30},
        )
        raw_frames = (resp.get("body") or {}).get("stackFrames") or []
        frames: list[DebugStackFrame] = []
        for item in raw_frames:
            if not isinstance(item, dict):
                continue
            source = item.get("source") or {}
            full_path = source.get("path") if isinstance(source, dict) else None
            frames.append(
                DebugStackFrame(
                    id=int(item.get("id", 0)),
                    name=str(item.get("name") or "<frame>"),
                    path=self._to_rel_path(full_path),
                    full_path=str(full_path) if full_path else None,
                    line=max(1, int(item.get("line", 1))),
                    col=max(1, int(item.get("column", 1))),
                )
            )
        self.frames = frames
        return frames

    async def fetch_scopes(self, frame_id: int) -> list[DebugScope]:
        resp = await self._send_request("scopes", {"frameId": frame_id})
        raw_scopes = (resp.get("body") or {}).get("scopes") or []
        scopes: list[DebugScope] = []
        for item in raw_scopes:
            if not isinstance(item, dict):
                continue
            scopes.append(
                DebugScope(
                    name=str(item.get("name") or "Scope"),
                    variables_reference=int(item.get("variablesReference", 0)),
                    expensive=bool(item.get("expensive", False)),
                )
            )
        return scopes

    async def fetch_variables(self, variables_reference: int) -> list[DebugVariable]:
        resp = await self._send_request(
            "variables",
            {"variablesReference": variables_reference, "count": 100},
        )
        raw_vars = (resp.get("body") or {}).get("variables") or []
        variables: list[DebugVariable] = []
        for item in raw_vars:
            if not isinstance(item, dict):
                continue
            variables.append(
                DebugVariable(
                    name=str(item.get("name") or ""),
                    value=str(item.get("value") or ""),
                    type=str(item.get("type") or ""),
                    variables_reference=int(item.get("variablesReference", 0)),
                )
            )
        return variables

    async def evaluate(
        self,
        expression: str,
        frame_id: int | None = None,
    ) -> DebugEvaluateResponse:
        args: dict[str, Any] = {"expression": expression, "context": "watch"}
        target_frame = frame_id if frame_id is not None else (
            self.frames[0].id if self.frames else None
        )
        if target_frame is not None:
            args["frameId"] = target_frame

        resp = await self._send_request("evaluate", args)
        body = resp.get("body") or {}
        return DebugEvaluateResponse(
            result=str(body.get("result") or ""),
            type=str(body.get("type") or ""),
            variables_reference=int(body.get("variablesReference", 0)),
        )

    def subscribe(self) -> tuple[list[dict[str, Any]], asyncio.Queue[dict[str, Any] | None], bool]:
        queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue(maxsize=512)
        is_done = self.status in ("terminated", "error")
        if not is_done:
            self._subscribers.add(queue)
        return list(self._history), queue, is_done

    def unsubscribe(self, queue: asyncio.Queue[dict[str, Any] | None]) -> None:
        self._subscribers.discard(queue)

    async def _emit(self, event: dict[str, Any]) -> None:
        self._history.append(event)
        for queue in list(self._subscribers):
            if queue.full():
                with contextlib.suppress(asyncio.QueueEmpty):
                    queue.get_nowait()
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(event)

    async def _close_subscribers(self) -> None:
        for queue in list(self._subscribers):
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(None)
        self._subscribers.clear()

    async def stop(self) -> None:
        if self._process is not None and self._process.returncode is None:
            with contextlib.suppress(Exception):
                await self._send_request(
                    "disconnect",
                    {"restart": False, "terminateDebuggee": True},
                    timeout=2.0,
                )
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

        for task in list(self._bg_tasks):
            task.cancel()
        self._bg_tasks.clear()

        for future in self._pending.values():
            if not future.done():
                future.set_exception(RuntimeError("Debug session stopped"))
        self._pending.clear()

        if self.status not in ("terminated", "error"):
            self.status = "terminated"
            await self._emit({"type": "terminated", "exit_code": self.exit_code})
        await self._close_subscribers()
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
        finally:
            if self.status not in ("terminated", "error"):
                self.status = "terminated"
                await self._emit({"type": "terminated", "exit_code": self.exit_code})
            await self._close_subscribers()

    async def _handle_stopped_event(self, body: dict[str, Any]) -> None:
        reason = str(body.get("reason") or "stopped")
        thread_id = body.get("threadId")
        if isinstance(thread_id, int):
            self.thread_id = thread_id
        self.status = "paused"

        frames: list[DebugStackFrame] = []
        with contextlib.suppress(Exception):
            frames = await self.fetch_stack(self.thread_id)

        await self._emit(
            {
                "type": "stopped",
                "reason": reason,
                "thread_id": self.thread_id,
                "frames": [frame.model_dump() for frame in frames],
                "top_frame": frames[0].model_dump() if frames else None,
            }
        )

    async def _dispatch(self, message: dict[str, Any]) -> None:
        msg_type = message.get("type")

        if msg_type == "response":
            req_seq = message.get("request_seq")
            if isinstance(req_seq, int) and req_seq in self._pending:
                fut = self._pending[req_seq]
                if not fut.done():
                    fut.set_result(message)
            return

        if msg_type != "event":
            return

        event_name = str(message.get("event") or "")
        body = message.get("body") or {}

        if event_name == "initialized":
            self._initialized_event.set()
        elif event_name == "stopped":
            task = asyncio.create_task(self._handle_stopped_event(body))
            self._bg_tasks.add(task)
            task.add_done_callback(self._bg_tasks.discard)
        elif event_name == "continued":
            self.status = "running"
            self.frames = []
            await self._emit({"type": "continued", "thread_id": body.get("threadId")})
        elif event_name == "output":
            category = str(body.get("category") or "console")
            if category in ("stdout", "stderr", "console"):
                stream = "stderr" if category == "stderr" else "stdout"
                text = str(body.get("output") or "")
                if text:
                    await self._emit({"type": "output", "stream": stream, "data": text})
        elif event_name == "exited":
            code = body.get("exitCode")
            if isinstance(code, int):
                self.exit_code = code
        elif event_name == "terminated":
            self.status = "terminated"
            await self._emit({"type": "terminated", "exit_code": self.exit_code})
            await self._close_subscribers()


class DapManager:
    """Tracks and cleans up active Python DAP debug sessions."""

    def __init__(self, fs_service: FileSystemService) -> None:
        self._fs_service = fs_service
        self._sessions: dict[str, DapSession] = {}

    async def start(
        self,
        workspace_root: Path,
        python_executable: str | None,
        request: DebugStartRequest,
    ) -> DebugSessionInfo:
        session_id = uuid.uuid4().hex[:12]
        target_abs = self._fs_service.resolve_safe(workspace_root, request.target)
        if not target_abs.exists() or not target_abs.is_file():
            raise FileNotFoundError(f"Debug target not found: {request.target}")

        cwd = (
            self._fs_service.resolve_safe(workspace_root, request.cwd)
            if request.cwd
            else workspace_root.resolve()
        )
        target_rel = target_abs.relative_to(workspace_root.resolve()).as_posix()

        resolved_bps: dict[Path, list[int | DebugBreakpointSpec]] = {}
        for rel_file, lines in request.breakpoints.items():
            if not lines:
                continue
            bp_abs = self._fs_service.resolve_safe(workspace_root, rel_file)
            resolved_bps[bp_abs] = list(lines)
        for rel_file, specs in request.breakpoint_specs.items():
            if not specs:
                continue
            bp_abs = self._fs_service.resolve_safe(workspace_root, rel_file)
            resolved_bps[bp_abs] = list(specs)

        extra_env = load_workspace_env(self._fs_service, workspace_root, request.env_file)

        session = DapSession(
            session_id=session_id,
            workspace_root=workspace_root,
            target_rel=target_rel,
            target_abs=target_abs,
            cwd=cwd,
            python_path=python_executable or sys.executable,
            args=request.args,
            breakpoints=resolved_bps,
            stop_on_entry=request.stop_on_entry,
            just_my_code=request.just_my_code,
            extra_env=extra_env,
        )
        self._prune_sessions()
        self._sessions[session_id] = session
        await session.start()
        return session.to_info()

    def _prune_sessions(self) -> None:
        if len(self._sessions) < MAX_DAP_SESSIONS:
            return
        for sid, sess in list(self._sessions.items()):
            if sess.status in ("terminated", "error"):
                self._sessions.pop(sid, None)
                if len(self._sessions) < MAX_DAP_SESSIONS:
                    break

    def get(self, session_id: str) -> DapSession:
        session = self._sessions.get(session_id)
        if session is None:
            raise KeyError(f"Debug session not found: {session_id}")
        return session

    def list_sessions(self) -> list[DebugSessionInfo]:
        return [s.to_info() for s in self._sessions.values()]

    async def shutdown(self) -> None:
        for session in list(self._sessions.values()):
            with contextlib.suppress(Exception):
                await session.stop()
        self._sessions.clear()
