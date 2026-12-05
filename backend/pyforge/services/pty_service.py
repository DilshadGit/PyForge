"""Cross-platform PTY terminal manager (Linux/macOS pty & Windows pywinpty) with venv activation."""

from __future__ import annotations

import asyncio
import codecs
import contextlib
import importlib
import os
import shutil
import signal
import struct
import sys
import tempfile
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

if sys.platform != "win32":
    import fcntl
    import pty
    import termios

from pyforge.schemas import TerminalSessionInfo, TerminalStartRequest
from pyforge.services.fs_service import FileSystemService

MAX_HISTORY_CHARS = 65_536
MAX_PTY_SESSIONS = 20


def _set_pty_winsize(fd: int, rows: int, cols: int) -> None:
    if sys.platform == "win32":
        return
    packed = struct.pack("HHHH", rows, cols, 0, 0)
    with contextlib.suppress(OSError):
        fcntl.ioctl(fd, termios.TIOCSWINSZ, packed)


def _detect_virtual_env(python_executable: str | None) -> tuple[str | None, str | None]:
    """Return (bin_dir, virtual_env_root) if python_executable belongs to a venv."""
    if not python_executable:
        return None, None
    exe = Path(python_executable)
    if not exe.exists():
        return None, None
    bin_dir = exe.parent
    venv_root = bin_dir.parent
    if (venv_root / "pyvenv.cfg").exists():
        return str(bin_dir), str(venv_root)
    return str(bin_dir), None


@dataclass
class _PtySession:
    term_id: str
    shell: str
    cwd: str
    active_env: str | None
    virtual_env: str | None
    decoder: codecs.IncrementalDecoder
    master_fd: int | None = None
    process: asyncio.subprocess.Process | None = None
    win_process: Any = None
    status: Literal["running", "exited", "closed"] = "running"
    exit_code: int | None = None
    history: str = ""
    subscribers: set[asyncio.Queue[dict[str, Any] | None]] = field(default_factory=set)
    wait_task: asyncio.Task[None] | None = None
    fd_closed: bool = False

    def to_info(self) -> TerminalSessionInfo:
        return TerminalSessionInfo(
            term_id=self.term_id,
            shell=self.shell,
            cwd=self.cwd,
            active_env=self.active_env,
            virtual_env=self.virtual_env,
            status=self.status,
            exit_code=self.exit_code,
        )


class PtyService:
    """Spawns and manages real interactive Linux pseudo-terminals (PTY)."""

    def __init__(self, fs_service: FileSystemService) -> None:
        self._fs_service = fs_service
        self._sessions: dict[str, _PtySession] = {}

    async def start(
        self,
        workspace_root: Path,
        python_executable: str | None,
        request: TerminalStartRequest,
    ) -> TerminalSessionInfo:
        term_id = uuid.uuid4().hex[:12]
        cwd_path = (
            self._fs_service.resolve_safe(workspace_root, request.cwd)
            if request.cwd
            else workspace_root.resolve()
        )
        env = os.environ.copy()
        env["TERM"] = "xterm-256color"
        env["COLORTERM"] = "truecolor"
        env.pop("PYTHONHOME", None)

        bin_dir, virtual_env = _detect_virtual_env(python_executable)
        if bin_dir:
            current_path = env.get("PATH", "")
            env["PATH"] = f"{bin_dir}{os.pathsep}{current_path}" if current_path else bin_dir
            env["PYFORGE_ENV_BIN"] = bin_dir
        if virtual_env:
            env["VIRTUAL_ENV"] = virtual_env
            env["VIRTUAL_ENV_PROMPT"] = f"({Path(virtual_env).name}) "

        if sys.platform == "win32":
            return await self._start_windows(
                term_id=term_id,
                cwd_path=cwd_path,
                env=env,
                python_executable=python_executable,
                virtual_env=virtual_env,
                request=request,
            )

        shell = os.environ.get("SHELL") or "/bin/bash"
        if not Path(shell).exists():
            shell = "/bin/sh"

        shell_args = [shell, "-i"]
        rc_path: Path | None = None
        if Path(shell).name == "bash" and (virtual_env or bin_dir):
            rc_lines = [
                'if [ -f "$HOME/.bashrc" ]; then source "$HOME/.bashrc"; fi',
            ]
            if virtual_env and (Path(virtual_env) / "bin" / "activate").exists():
                rc_lines.append('source "$VIRTUAL_ENV/bin/activate"')
            elif bin_dir:
                rc_lines.append('export PATH="$PYFORGE_ENV_BIN:$PATH"')
            rc_lines.append('rm -f "$PYFORGE_BASH_RC"')
            with tempfile.NamedTemporaryFile(
                mode="w",
                prefix="pyforge-rc-",
                suffix=".sh",
                delete=False,
                encoding="utf-8",
            ) as tmp:
                tmp.write("\n".join(rc_lines) + "\n")
                rc_path = Path(tmp.name)
            env["PYFORGE_BASH_RC"] = str(rc_path)
            shell_args = [shell, "--rcfile", str(rc_path), "-i"]

        master_fd, slave_fd = pty.openpty()
        _set_pty_winsize(slave_fd, request.rows, request.cols)

        def _setup_ctty() -> None:
            os.setsid()
            fcntl.ioctl(slave_fd, termios.TIOCSCTTY, 0)

        try:
            proc = await asyncio.create_subprocess_exec(
                *shell_args,
                cwd=str(cwd_path),
                env=env,
                stdin=slave_fd,
                stdout=slave_fd,
                stderr=slave_fd,
                preexec_fn=_setup_ctty,
            )
        except Exception:
            os.close(master_fd)
            os.close(slave_fd)
            if rc_path is not None:
                with contextlib.suppress(OSError):
                    rc_path.unlink()
            raise

        os.close(slave_fd)
        os.set_blocking(master_fd, False)

        session = _PtySession(
            term_id=term_id,
            shell=shell,
            cwd=str(cwd_path),
            active_env=python_executable,
            virtual_env=virtual_env,
            master_fd=master_fd,
            process=proc,
            decoder=codecs.getincrementaldecoder("utf-8")("replace"),
        )
        self._prune_sessions()
        self._sessions[term_id] = session

        loop = asyncio.get_running_loop()
        loop.add_reader(master_fd, self._on_master_readable, session)
        session.wait_task = asyncio.create_task(
            self._wait_for_exit(session),
            name=f"pyforge-pty-{term_id}",
        )
        return session.to_info()

    async def _start_windows(
        self,
        term_id: str,
        cwd_path: Path,
        env: dict[str, str],
        python_executable: str | None,
        virtual_env: str | None,
        request: TerminalStartRequest,
    ) -> TerminalSessionInfo:
        try:
            winpty_mod = importlib.import_module("winpty")
        except ImportError as exc:
            raise RuntimeError(
                "pywinpty is required for integrated terminal support on Windows"
            ) from exc

        shell = shutil.which("powershell.exe") or os.environ.get("COMSPEC") or "cmd.exe"
        safe_cols = max(20, min(400, request.cols))
        safe_rows = max(5, min(200, request.rows))
        win_proc = winpty_mod.PtyProcess.spawn(
            [shell],
            cwd=str(cwd_path),
            env=env,
            dimensions=(safe_rows, safe_cols),
        )
        session = _PtySession(
            term_id=term_id,
            shell=shell,
            cwd=str(cwd_path),
            active_env=python_executable,
            virtual_env=virtual_env,
            win_process=win_proc,
            decoder=codecs.getincrementaldecoder("utf-8")("replace"),
        )
        self._prune_sessions()
        self._sessions[term_id] = session
        session.wait_task = asyncio.create_task(
            self._win_read_loop(session),
            name=f"pyforge-winpty-{term_id}",
        )
        return session.to_info()

    async def _win_read_loop(self, session: _PtySession) -> None:
        win_proc = session.win_process
        try:
            while session.status == "running":
                try:
                    chunk = await asyncio.to_thread(win_proc.read, 4096)
                except EOFError:
                    break
                except OSError:
                    break
                if not chunk:
                    break
                text = (
                    chunk
                    if isinstance(chunk, str)
                    else session.decoder.decode(chunk, final=False)
                )
                if text:
                    self._publish(session, {"type": "output", "data": text}, append_history=text)
        except asyncio.CancelledError:
            return
        finally:
            exit_code = getattr(win_proc, "exitstatus", None)
            session.exit_code = exit_code if isinstance(exit_code, int) else None
            if session.status == "running":
                session.status = "exited"
            self._publish(
                session,
                {"type": "exit", "status": session.status, "exit_code": session.exit_code},
            )
            for queue in list(session.subscribers):
                with contextlib.suppress(asyncio.QueueFull):
                    queue.put_nowait(None)
            session.subscribers.clear()

    def _on_master_readable(self, session: _PtySession) -> None:
        if session.fd_closed or session.master_fd is None:
            return
        try:
            raw = os.read(session.master_fd, 4096)
        except BlockingIOError:
            return
        except OSError:
            self._detach_reader(session)
            return

        if not raw:
            self._detach_reader(session)
            return

        text = session.decoder.decode(raw, final=False)
        if text:
            self._publish(session, {"type": "output", "data": text}, append_history=text)

    def _detach_reader(self, session: _PtySession) -> None:
        if session.fd_closed or session.master_fd is None:
            session.fd_closed = True
            return
        loop = asyncio.get_running_loop()
        with contextlib.suppress(Exception):
            loop.remove_reader(session.master_fd)
        session.fd_closed = True
        with contextlib.suppress(OSError):
            os.close(session.master_fd)

    def _publish(
        self,
        session: _PtySession,
        event: dict[str, Any],
        append_history: str | None = None,
    ) -> None:
        if append_history:
            combined = session.history + append_history
            if len(combined) > MAX_HISTORY_CHARS:
                combined = combined[-MAX_HISTORY_CHARS:]
            session.history = combined

        for queue in list(session.subscribers):
            if queue.full():
                with contextlib.suppress(asyncio.QueueEmpty):
                    queue.get_nowait()
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(event)

    async def _wait_for_exit(self, session: _PtySession) -> None:
        assert session.process is not None
        exit_code = await session.process.wait()
        # Drain any final buffered output briefly
        await asyncio.sleep(0.03)
        self._detach_reader(session)
        tail = session.decoder.decode(b"", final=True)
        if tail:
            self._publish(session, {"type": "output", "data": tail}, append_history=tail)

        session.exit_code = exit_code
        if session.status == "running":
            session.status = "exited"
        self._publish(
            session,
            {"type": "exit", "status": session.status, "exit_code": exit_code},
        )
        for queue in list(session.subscribers):
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(None)
        session.subscribers.clear()

    def write(self, term_id: str, data: str) -> None:
        session = self._sessions.get(term_id)
        if session is None or session.status != "running":
            return
        if session.win_process is not None:
            with contextlib.suppress(OSError, EOFError):
                session.win_process.write(data)
            return
        if session.fd_closed or session.master_fd is None:
            return
        with contextlib.suppress(OSError):
            os.write(session.master_fd, data.encode("utf-8"))

    def resize(self, term_id: str, cols: int, rows: int) -> None:
        session = self._sessions.get(term_id)
        if session is None or session.status != "running":
            return
        safe_cols = max(20, min(400, cols))
        safe_rows = max(5, min(200, rows))
        if session.win_process is not None:
            with contextlib.suppress(OSError):
                session.win_process.setwinsize(safe_rows, safe_cols)
            return
        if session.fd_closed or session.master_fd is None:
            return
        _set_pty_winsize(session.master_fd, safe_rows, safe_cols)
        if session.process is not None and session.process.returncode is None:
            with contextlib.suppress(OSError):
                os.killpg(session.process.pid, signal.SIGWINCH)

    def subscribe(
        self,
        term_id: str,
    ) -> tuple[str, asyncio.Queue[dict[str, Any] | None], bool]:
        session = self._sessions.get(term_id)
        if session is None:
            raise KeyError(f"Terminal session not found: {term_id}")
        queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue(maxsize=512)
        is_done = session.status != "running"
        if not is_done:
            session.subscribers.add(queue)
        return session.history, queue, is_done

    def unsubscribe(self, term_id: str, queue: asyncio.Queue[dict[str, Any] | None]) -> None:
        session = self._sessions.get(term_id)
        if session is not None:
            session.subscribers.discard(queue)

    def _prune_sessions(self) -> None:
        if len(self._sessions) < MAX_PTY_SESSIONS:
            return
        for tid, sess in list(self._sessions.items()):
            if sess.status != "running":
                self._sessions.pop(tid, None)
                if len(self._sessions) < MAX_PTY_SESSIONS:
                    break

    def list_sessions(self) -> list[TerminalSessionInfo]:
        return [session.to_info() for session in self._sessions.values()]

    async def close(self, term_id: str) -> TerminalSessionInfo:
        session = self._sessions.get(term_id)
        if session is None:
            raise KeyError(f"Terminal session not found: {term_id}")

        session.status = "closed"
        if session.win_process is not None:
            with contextlib.suppress(OSError):
                session.win_process.terminate()
        elif session.process is not None and session.process.returncode is None:
            with contextlib.suppress(OSError):
                os.killpg(session.process.pid, signal.SIGHUP)
            try:
                await asyncio.wait_for(session.process.wait(), timeout=1.5)
            except TimeoutError:
                with contextlib.suppress(OSError):
                    os.killpg(session.process.pid, signal.SIGKILL)
                with contextlib.suppress(TimeoutError):
                    await asyncio.wait_for(session.process.wait(), timeout=1.5)

        self._detach_reader(session)
        if session.wait_task is not None and not session.wait_task.done():
            session.wait_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await session.wait_task
        return session.to_info()

    async def shutdown(self) -> None:
        for term_id in list(self._sessions):
            with contextlib.suppress(KeyError, OSError):
                await self.close(term_id)
        self._sessions.clear()
