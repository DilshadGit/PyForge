#!/usr/bin/env python3
"""PyForge Performance & Stability Benchmark Suite.

Run via:
    uv run --directory backend python ../scripts/bench_perf.py
"""

from __future__ import annotations

import asyncio
import os
import tempfile
import time
from pathlib import Path

from pyforge.api.deps import AppState
from pyforge.config import Settings
from pyforge.db.store import StateStore
from pyforge.schemas import RunStartRequest, SearchRequest, TerminalStartRequest
from pyforge.services.fs_service import FileSystemService
from pyforge.services.plugin_service import PluginService
from pyforge.services.ruff_service import RuffService
from pyforge.services.search_service import SearchService


def _ms(start: float) -> float:
    return (time.perf_counter() - start) * 1000.0


async def bench_startup() -> None:
    with tempfile.TemporaryDirectory(prefix="pyforge-bench-startup-") as td:
        root = Path(td)
        t0 = time.perf_counter()
        store = StateStore(root / "pyforge.sqlite3")
        sqlite_ms = _ms(t0)

        t1 = time.perf_counter()
        plugins = PluginService(store)
        loaded = plugins.reload()
        plugin_ms = _ms(t1)

        t2 = time.perf_counter()
        state = AppState(Settings(data_dir=root / "app"))
        appstate_ms = _ms(t2)
        await state.shutdown()

        print(
            f"[startup] sqlite_wal={sqlite_ms:.1f}ms | "
            f"plugins({len(loaded)})={plugin_ms:.1f}ms | "
            f"app_state={appstate_ms:.1f}ms"
        )


async def bench_large_repo_search(file_count: int = 5000) -> None:
    search = SearchService()
    with tempfile.TemporaryDirectory(prefix="pyforge-bench-repo-") as td:
        root = Path(td)
        # Create 50 directories x 100 files = 5,000 files
        dirs = 50
        per_dir = file_count // dirs
        for d in range(dirs):
            subdir = root / f"pkg_{d:02d}"
            subdir.mkdir()
            for f in range(per_dir):
                marker = "PYFORGE_BENCH_NEEDLE" if (d == 25 and f == 42) else "placeholder"
                (subdir / f"mod_{f:03d}.py").write_text(
                    f"def fn_{d}_{f}():\n    return '{marker}'\n",
                    encoding="utf-8",
                )

        t0 = time.perf_counter()
        index = search.list_files(root, limit=file_count + 500)
        index_ms = _ms(t0)

        t1 = time.perf_counter()
        res = await search.search(
            root,
            SearchRequest(query="PYFORGE_BENCH_NEEDLE", max_results=50),
        )
        search_ms = _ms(t1)

        print(
            f"[large-repo] files_indexed={len(index.files)} ({index_ms:.1f}ms) | "
            f"search_matches={len(res.matches)} engine={res.engine} ({search_ms:.1f}ms)"
        )


async def bench_large_file_ruff(line_count: int = 50_000) -> None:
    fs = FileSystemService()
    ruff = RuffService(fs)
    with tempfile.TemporaryDirectory(prefix="pyforge-bench-file-") as td:
        root = Path(td)
        lines = [
            f"def func_{i}(x: int) -> int:\n    return x + {i}\n"
            for i in range(line_count // 2)
        ]
        content = "\n".join(lines) + "\n"

        t0 = time.perf_counter()
        write_res = fs.write_file(root, "huge.py", content)
        write_ms = _ms(t0)

        t1 = time.perf_counter()
        read_res = fs.read_file(root, "huge.py")
        read_ms = _ms(t1)

        t2 = time.perf_counter()
        check_res = await ruff.check(root, "huge.py", read_res.content)
        check_ms = _ms(t2)

        t3 = time.perf_counter()
        fmt_res = await ruff.format_code(root, "huge.py", read_res.content)
        fmt_ms = _ms(t3)

        actual_lines = read_res.content.count("\n")
        print(
            f"[large-file] lines={actual_lines} size={write_res.size / 1024:.0f}KB | "
            f"write={write_ms:.1f}ms read={read_ms:.1f}ms | "
            f"ruff_check={check_ms:.1f}ms (diags={len(check_res.diagnostics)}) | "
            f"ruff_format={fmt_ms:.1f}ms (avail={fmt_res.available})"
        )


async def bench_session_cleanup() -> None:
    with tempfile.TemporaryDirectory(prefix="pyforge-bench-cleanup-") as td:
        root = Path(td)
        state = AppState(Settings(data_dir=root / "app"))

        # EventHub bounded queue check
        q = state.events.subscribe()
        for i in range(400):
            await state.events.publish("fs.changed", {"seq": i})
        hub_qsize = q.qsize()
        state.events.unsubscribe(q)

        # PTY fd & process cleanup check
        pty_info = await state.pty.start(root, None, TerminalStartRequest(cols=80, rows=24))
        session = state.pty._sessions[pty_info.term_id]
        master_fd = session.master_fd
        await state.pty.close(pty_info.term_id)
        fd_closed = False
        try:
            os.fstat(master_fd)
        except OSError:
            fd_closed = True

        # RunService bounded history check
        (root / "fast.py").write_text("for i in range(5): print(i)\n", encoding="utf-8")
        run_info = await state.runner.start(
            root,
            os.sys.executable,
            RunStartRequest(mode="file", target="fast.py"),
        )
        await asyncio.sleep(0.2)

        await state.shutdown()
        print(
            f"[cleanup] event_hub_qsize={hub_qsize} (max=256) | "
            f"pty_fd_closed={fd_closed} | run_id={run_info.run_id}"
        )


async def main() -> None:
    print("=== PyForge Performance & Stability Benchmark ===")
    await bench_startup()
    await bench_large_repo_search()
    await bench_large_file_ruff()
    await bench_session_cleanup()


if __name__ == "__main__":
    asyncio.run(main())
