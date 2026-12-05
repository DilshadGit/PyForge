"""Performance, stress, and resource-cleanup stability tests."""

from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

from pyforge.api.deps import AppState
from pyforge.config import Settings
from pyforge.schemas import RunStartRequest, SearchRequest, TerminalStartRequest
from pyforge.services.fs_service import FileSystemService
from pyforge.services.ruff_service import RuffService
from pyforge.services.run_service import MAX_RUN_HISTORY, MAX_RUN_SESSIONS
from pyforge.services.search_service import SearchService


async def test_startup_and_shutdown_clean(tmp_path: Path) -> None:
    state = AppState(Settings(data_dir=tmp_path / "app"))
    assert len(state.plugins.list_plugins()) >= 0
    assert state.store.get_lsp_servers()
    await state.shutdown()


async def test_large_repo_indexing_and_search(tmp_path: Path) -> None:
    search = SearchService()
    total_files = 5000
    dirs = 50
    per_dir = total_files // dirs

    for d in range(dirs):
        sub = tmp_path / f"pkg_{d:02d}"
        sub.mkdir()
        for f in range(per_dir):
            marker = "PYFORGE_STRESS_TARGET" if (d == 42 and f == 17) else "value"
            (sub / f"file_{f:03d}.py").write_text(f"x = '{marker}'\n", encoding="utf-8")

    index = search.list_files(tmp_path, limit=total_files + 100)
    assert len(index.files) == total_files
    assert index.truncated is False

    res = await search.search(
        tmp_path,
        SearchRequest(query="PYFORGE_STRESS_TARGET", max_results=20),
    )
    assert len(res.matches) == 1
    assert res.matches[0].path == "pkg_42/file_017.py"


async def test_large_file_fs_and_ruff(tmp_path: Path) -> None:
    fs = FileSystemService()
    ruff = RuffService(fs)

    # 50,000+ lines Python file
    lines = [f"def fn_{i}(v: int) -> int:\n    return v + {i}\n" for i in range(25_001)]
    content = "\n".join(lines) + "\n"
    assert content.count("\n") >= 50_000

    write_res = fs.write_file(tmp_path, "large.py", content)
    assert write_res.size > 0

    read_res = fs.read_file(tmp_path, "large.py")
    assert read_res.content == content

    check_res = await ruff.check(tmp_path, "large.py", read_res.content)
    assert check_res.available is True
    assert check_res.diagnostics == []

    fmt_res = await ruff.format_code(tmp_path, "large.py", read_res.content)
    assert fmt_res.available is True


async def test_event_hub_bounded_queue_and_unsubscribe(tmp_path: Path) -> None:
    state = AppState(Settings(data_dir=tmp_path / "app"))
    try:
        queue = state.events.subscribe()
        for i in range(500):
            await state.events.publish("fs.changed", {"seq": i})
        assert queue.qsize() == 256
        state.events.unsubscribe(queue)
        assert queue not in state.events._subscribers
    finally:
        await state.shutdown()


async def test_pty_cleanup_closes_fd_and_process(tmp_path: Path) -> None:
    state = AppState(Settings(data_dir=tmp_path / "app"))
    try:
        info = await state.pty.start(tmp_path, None, TerminalStartRequest(cols=80, rows=24))
        session = state.pty._sessions[info.term_id]
        master_fd = session.master_fd
        assert session.fd_closed is False

        closed = await state.pty.close(info.term_id)
        assert closed.status == "closed"
        assert session.fd_closed is True

        # Confirm the OS file descriptor is genuinely closed
        raised = False
        try:
            os.fstat(master_fd)
        except OSError:
            raised = True
        assert raised is True
    finally:
        await state.shutdown()


async def test_run_service_bounded_history_and_session_pruning(tmp_path: Path) -> None:
    state = AppState(Settings(data_dir=tmp_path / "app"))
    try:
        noisy = tmp_path / "noisy.py"
        noisy.write_text(
            f"for i in range({MAX_RUN_HISTORY + 250}):\n    print(f'line {{i}}')\n",
            encoding="utf-8",
        )
        info = await state.runner.start(
            tmp_path,
            sys.executable,
            RunStartRequest(mode="file", target="noisy.py"),
        )
        session = state.runner._sessions[info.run_id]
        assert session.task is not None
        await asyncio.wait_for(session.task, timeout=10.0)
        assert len(session.history) <= MAX_RUN_HISTORY

        # Verify finished sessions are pruned past MAX_RUN_SESSIONS
        quick = tmp_path / "quick.py"
        quick.write_text("print('ok')\n", encoding="utf-8")
        for _ in range(MAX_RUN_SESSIONS + 5):
            r = await state.runner.start(
                tmp_path,
                sys.executable,
                RunStartRequest(mode="file", target="quick.py"),
            )
            s = state.runner._sessions[r.run_id]
            assert s.task is not None
            await asyncio.wait_for(s.task, timeout=10.0)
        assert len(state.runner._sessions) <= MAX_RUN_SESSIONS
    finally:
        await state.shutdown()
