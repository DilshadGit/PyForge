"""Persistent Python Scratchpad & `# %%` inline cell execution kernel."""

from __future__ import annotations

import asyncio
import contextlib
import json
import sys
from pathlib import Path
from typing import Any

from pyforge.schemas import ScratchpadExecResponse, ScratchpadStatusResponse, ScratchpadVar

_KERNEL_SCRIPT = r"""
import ast, base64, io, json, sys, time, traceback, contextlib

namespace = {"__name__": "__pyforge_scratchpad__"}
exec_count = 0

def extract_rich_table(val):
    try:
        # pandas DataFrame / Series or polars DataFrame
        cls_mod = type(val).__module__
        cls_name = type(val).__name__
        if cls_name == "DataFrame" and ("pandas" in cls_mod or "polars" in cls_mod):
            total = len(val)
            head = val.head(50)
            if "pandas" in cls_mod:
                cols = [str(c) for c in head.columns.tolist()]
                rows = [
                    [str(cell) for cell in row]
                    for row in head.itertuples(index=False, name=None)
                ]
            else:
                cols = [str(c) for c in head.columns]
                rows = [[str(cell) for cell in row] for row in head.rows()]
            return {"columns": cols, "rows": rows, "total_rows": int(total)}
    except Exception:
        pass
    return None

def collect_matplotlib_images():
    images = []
    plt = sys.modules.get("matplotlib.pyplot")
    if plt is None:
        return images
    try:
        for num in list(plt.get_fignums())[:5]:
            fig = plt.figure(num)
            buf = io.BytesIO()
            fig.savefig(buf, format="png", bbox_inches="tight", dpi=110)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            images.append(f"data:image/png;base64,{b64}")
        if images:
            plt.close("all")
    except Exception:
        pass
    return images

def summarize_vars(ns):
    items = []
    for k, v in list(ns.items()):
        if k.startswith("_") or callable(v) and getattr(v, "__module__", "") == "builtins":
            continue
        if type(v).__name__ == "module":
            continue
        try:
            r = repr(v)
        except Exception:
            r = "<unrepresentable>"
        if len(r) > 120:
            r = r[:117] + "..."
        items.append({"name": k, "type": type(v).__name__, "repr": r})
    items.sort(key=lambda item: item["name"].lower())
    return items[:60]

for raw_line in sys.stdin:
    raw_line = raw_line.strip()
    if not raw_line:
        continue
    try:
        req = json.loads(raw_line)
    except Exception:
        continue
    if req.get("op") == "shutdown":
        break
    code = req.get("code", "")
    exec_count += 1
    out_buf = io.StringIO()
    err_buf = io.StringIO()
    result_repr = None
    rich_table = None
    rich_images = []
    error_text = None
    t0 = time.perf_counter()
    try:
        tree = ast.parse(code, filename="<scratchpad>", mode="exec")
        last_expr = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last_expr = ast.Expression(tree.body.pop().value)
            ast.fix_missing_locations(last_expr)
        with contextlib.redirect_stdout(out_buf), contextlib.redirect_stderr(err_buf):
            if tree.body:
                exec(compile(tree, "<scratchpad>", "exec"), namespace)
            if last_expr is not None:
                val = eval(compile(last_expr, "<scratchpad>", "eval"), namespace)
                if val is not None:
                    namespace["_"] = val
                    result_repr = repr(val)
                    rich_table = extract_rich_table(val)
        rich_images = collect_matplotlib_images()
    except Exception:
        error_text = traceback.format_exc()
    elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
    resp = {
        "exec_count": exec_count,
        "stdout": out_buf.getvalue(),
        "stderr": err_buf.getvalue(),
        "result": result_repr,
        "error": error_text,
        "duration_ms": elapsed,
        "variables": summarize_vars(namespace),
        "rich_table": rich_table,
        "rich_images": rich_images,
    }
    sys.stdout.write(json.dumps(resp) + "\n")
    sys.stdout.flush()
"""


class ScratchpadService:
    """Maintains a persistent Python subprocess kernel for interactive cell execution."""

    def __init__(self) -> None:
        self._process: asyncio.subprocess.Process | None = None
        self._workspace: Path | None = None
        self._python_path: str | None = None
        self._exec_count = 0
        self._variables: list[ScratchpadVar] = []
        self._lock = asyncio.Lock()

    @property
    def is_running(self) -> bool:
        return self._process is not None and self._process.returncode is None

    def status(self, active_python: str | None = None) -> ScratchpadStatusResponse:
        return ScratchpadStatusResponse(
            running=self.is_running,
            python_path=self._python_path or active_python or sys.executable,
            exec_count=self._exec_count,
            variables=list(self._variables),
        )

    async def _ensure_kernel(self, workspace_root: Path, python_executable: str | None) -> None:
        resolved = workspace_root.resolve()
        target_py = python_executable or sys.executable
        if self.is_running and self._workspace == resolved and self._python_path == target_py:
            return
        await self._stop_unlocked()
        self._process = await asyncio.create_subprocess_exec(
            target_py,
            "-u",
            "-c",
            _KERNEL_SCRIPT,
            cwd=str(resolved),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        self._workspace = resolved
        self._python_path = target_py
        self._exec_count = 0
        self._variables = []

    async def execute(
        self,
        workspace_root: Path,
        python_executable: str | None,
        code: str,
    ) -> ScratchpadExecResponse:
        async with self._lock:
            await self._ensure_kernel(workspace_root, python_executable)
            assert self._process is not None
            assert self._process.stdin is not None
            assert self._process.stdout is not None

            payload = json.dumps({"op": "exec", "code": code}) + "\n"
            self._process.stdin.write(payload.encode("utf-8"))
            await self._process.stdin.drain()

            raw_line = await asyncio.wait_for(self._process.stdout.readline(), timeout=20.0)
            if not raw_line:
                await self._stop_unlocked()
                raise RuntimeError("Scratchpad Python kernel exited unexpectedly")

            data: dict[str, Any] = json.loads(raw_line.decode("utf-8"))
            self._exec_count = int(data.get("exec_count", self._exec_count + 1))
            self._variables = [
                ScratchpadVar(
                    name=str(v.get("name", "")),
                    type=str(v.get("type", "")),
                    repr=str(v.get("repr", "")),
                )
                for v in data.get("variables") or []
            ]
            return ScratchpadExecResponse(
                exec_count=self._exec_count,
                stdout=str(data.get("stdout", "")),
                stderr=str(data.get("stderr", "")),
                result=data.get("result"),
                error=data.get("error"),
                duration_ms=float(data.get("duration_ms", 0.0)),
                variables=list(self._variables),
            )

    async def reset(self) -> ScratchpadStatusResponse:
        async with self._lock:
            await self._stop_unlocked()
            return self.status()

    async def shutdown(self) -> None:
        async with self._lock:
            await self._stop_unlocked()

    async def _stop_unlocked(self) -> None:
        if self._process is not None and self._process.returncode is None:
            if self._process.stdin is not None:
                with contextlib.suppress(Exception):
                    self._process.stdin.write(b'{"op":"shutdown"}\n')
                    await self._process.stdin.drain()
            try:
                await asyncio.wait_for(self._process.wait(), timeout=1.5)
            except TimeoutError:
                self._process.terminate()
                with contextlib.suppress(TimeoutError):
                    await asyncio.wait_for(self._process.wait(), timeout=1.5)
                if self._process.returncode is None:
                    self._process.kill()
                    await self._process.wait()
        self._process = None
        self._exec_count = 0
        self._variables = []
