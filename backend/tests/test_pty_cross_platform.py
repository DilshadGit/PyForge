"""Unit tests for cross-platform Windows pywinpty terminal backend."""

from __future__ import annotations

import asyncio
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from pyforge.schemas import TerminalStartRequest
from pyforge.services.fs_service import FileSystemService
from pyforge.services.pty_service import PtyService


class _FakeWinPtyProcess:
    def __init__(self, cmd: list[str], cwd: str, env: dict[str, str], dimensions: tuple[int, int]):
        self.cmd = cmd
        self.cwd = cwd
        self.env = env
        self.dimensions = dimensions
        self.written: list[str] = []
        self.terminated = False
        self.exitstatus = 0
        self._reads = ["Windows PowerShell\r\n", ""]

    @classmethod
    def spawn(
        cls,
        cmd: list[str],
        cwd: str,
        env: dict[str, str],
        dimensions: tuple[int, int],
    ) -> _FakeWinPtyProcess:
        return cls(cmd, cwd, env, dimensions)

    def read(self, _size: int) -> str:
        if self._reads:
            return self._reads.pop(0)
        return ""

    def write(self, data: str) -> None:
        self.written.append(data)

    def setwinsize(self, rows: int, cols: int) -> None:
        self.dimensions = (rows, cols)

    def terminate(self) -> None:
        self.terminated = True


async def test_windows_pywinpty_spawn_write_resize_and_close(tmp_path: Path) -> None:
    svc = PtyService(FileSystemService())
    fake_winpty = SimpleNamespace(PtyProcess=_FakeWinPtyProcess)

    with (
        patch("pyforge.services.pty_service.sys.platform", "win32"),
        patch("pyforge.services.pty_service.shutil.which", return_value="powershell.exe"),
        patch("pyforge.services.pty_service.importlib.import_module", return_value=fake_winpty),
    ):
        info = await svc.start(tmp_path, None, TerminalStartRequest(cols=100, rows=30))
        assert info.status == "running"

        session = svc._sessions[info.term_id]
        assert session.win_process is not None
        assert session.win_process.dimensions == (30, 100)

        svc.write(info.term_id, "echo hi\r\n")
        assert session.win_process.written == ["echo hi\r\n"]

        svc.resize(info.term_id, cols=120, rows=40)
        assert session.win_process.dimensions == (40, 120)

        await asyncio.sleep(0.05)
        assert "Windows PowerShell" in session.history

        closed = await svc.close(info.term_id)
        assert closed.status == "closed"
        assert session.win_process.terminated is True
        await svc.shutdown()
