"""Structured pytest test discovery and execution with JUnit XML parsing."""

from __future__ import annotations

import ast
import asyncio
import contextlib
import json
import re
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Literal

from pyforge.schemas import (
    FileCoverageInfo,
    PytestCoverageResponse,
    PytestDiscoverResponse,
    PytestRunResponse,
    PytestTestCase,
)
from pyforge.services.fs_service import FileSystemService

_TB_LOC_RE = re.compile(r"([^\s:\"'<>]+\.py):(\d+):")


def _extract_test_lines(file_path: Path) -> dict[str, int]:
    """Return a map of test function/method name -> 1-based line number."""
    try:
        source = file_path.read_text(encoding="utf-8", errors="replace")
        tree = ast.parse(source)
    except (OSError, SyntaxError):
        return {}

    lines: dict[str, int] = {}
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name.startswith(
            "test_"
        ):
            lines.setdefault(node.name, node.lineno)
        elif isinstance(node, ast.ClassDef):
            for item in node.body:
                if isinstance(
                    item, (ast.FunctionDef, ast.AsyncFunctionDef)
                ) and item.name.startswith("test_"):
                    lines[f"{node.name}::{item.name}"] = item.lineno
    return lines


def _extract_traceback_location(
    tb_text: str,
    workspace_root: Path,
) -> tuple[str | None, int | None]:
    matches = _TB_LOC_RE.findall(tb_text)
    if not matches:
        return None, None
    # Prefer the last frame inside the workspace root
    for raw_file, raw_line in reversed(matches):
        candidate = Path(raw_file)
        if not candidate.is_absolute():
            candidate = (workspace_root / candidate).resolve()
        else:
            candidate = candidate.resolve()
        if candidate.is_relative_to(workspace_root):
            return candidate.relative_to(workspace_root).as_posix(), int(raw_line)
    last_file, last_line = matches[-1]
    return last_file, int(last_line)


class TestExplorerService:
    """Discovers and runs pytest tests with structured pass/fail/skip & traceback data."""

    def __init__(self, fs_service: FileSystemService) -> None:
        self._fs_service = fs_service

    async def discover(
        self,
        workspace_root: Path,
        python_executable: str,
    ) -> PytestDiscoverResponse:
        root = workspace_root.resolve()
        proc = await asyncio.create_subprocess_exec(
            python_executable,
            "-m",
            "pytest",
            "--collect-only",
            "-q",
            cwd=str(root),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        try:
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=20.0)
        except TimeoutError:
            proc.kill()
            await proc.wait()
            return PytestDiscoverResponse(
                available=True,
                tests=[],
                error="pytest discovery timed out after 20s",
            )
        out_text = stdout.decode("utf-8", errors="replace")
        err_text = stderr.decode("utf-8", errors="replace")

        if proc.returncode not in (0, 5) and "No module named pytest" in err_text:
            return PytestDiscoverResponse(
                available=False,
                tests=[],
                error="pytest is not installed in the active Python environment",
            )

        line_cache: dict[str, dict[str, int]] = {}
        tests: list[PytestTestCase] = []
        for raw_line in out_text.splitlines():
            line = raw_line.strip()
            if not line or "::" not in line or line.startswith(("=", "-", "<")):
                continue
            # Strip parametrize suffix when resolving AST line numbers
            file_part, _, rest = line.partition("::")
            rel_file = Path(file_part).as_posix()
            if rel_file not in line_cache:
                line_cache[rel_file] = _extract_test_lines(root / rel_file)

            lookup_key = rest.split("[", 1)[0]
            simple_name = lookup_key.split("::")[-1]
            lineno = line_cache[rel_file].get(lookup_key) or line_cache[rel_file].get(simple_name)

            tests.append(
                PytestTestCase(
                    node_id=line,
                    name=rest,
                    file=rel_file,
                    line=lineno,
                    outcome="idle",
                )
            )

        error_msg = err_text.strip() if proc.returncode not in (0, 5) and not tests else None
        return PytestDiscoverResponse(available=True, tests=tests, error=error_msg)

    async def run_tests(
        self,
        workspace_root: Path,
        python_executable: str,
        node_ids: list[str] | None = None,
    ) -> PytestRunResponse:
        root = workspace_root.resolve()
        safe_targets: list[str] = []
        for nid in node_ids or []:
            file_part = nid.split("::", 1)[0]
            self._fs_service.resolve_safe(root, file_part)
            safe_targets.append(nid)

        with tempfile.NamedTemporaryFile(
            prefix="pyforge-junit-",
            suffix=".xml",
            delete=False,
        ) as tmp:
            junit_path = Path(tmp.name)

        t0 = time.perf_counter()
        try:
            cmd = [
                python_executable,
                "-m",
                "pytest",
                f"--junitxml={junit_path}",
                "--tb=short",
                "-v",
            ]
            if safe_targets:
                cmd.extend(["--", *safe_targets])
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                cwd=str(root),
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT,
            )
            try:
                stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=120.0)
            except TimeoutError:
                proc.kill()
                await proc.wait()
                return PytestRunResponse(
                    available=True,
                    exit_code=124,
                    raw_output="pytest run timed out after 120s",
                    duration_ms=round((time.perf_counter() - t0) * 1000.0, 1),
                )
            raw_output = stdout.decode("utf-8", errors="replace")
            duration_ms = (time.perf_counter() - t0) * 1000.0

            if proc.returncode != 0 and "No module named pytest" in raw_output:
                return PytestRunResponse(
                    available=False,
                    exit_code=proc.returncode or 1,
                    raw_output=raw_output,
                    duration_ms=duration_ms,
                )

            results = self._parse_junit_xml(junit_path, root)
            passed = sum(1 for r in results if r.outcome == "passed")
            failed = sum(1 for r in results if r.outcome == "failed")
            skipped = sum(1 for r in results if r.outcome == "skipped")
            errors = sum(1 for r in results if r.outcome == "error")

            return PytestRunResponse(
                available=True,
                exit_code=proc.returncode or 0,
                passed=passed,
                failed=failed,
                skipped=skipped,
                errors=errors,
                duration_ms=round(duration_ms, 1),
                results=results,
                raw_output=raw_output[-20_000:],
            )
        finally:
            with contextlib.suppress(OSError):
                junit_path.unlink()

    def _parse_junit_xml(self, junit_path: Path, workspace_root: Path) -> list[PytestTestCase]:
        if not junit_path.exists() or junit_path.stat().st_size == 0:
            return []
        try:
            raw_xml = junit_path.read_text(encoding="utf-8", errors="replace")
            if "<!DOCTYPE" in raw_xml or "<!ENTITY" in raw_xml:
                return []
            root_el = ET.fromstring(raw_xml)
        except (OSError, ET.ParseError):
            return []

        line_cache: dict[str, dict[str, int]] = {}
        cases: list[PytestTestCase] = []
        for tc in root_el.iter("testcase"):
            name = tc.attrib.get("name") or "test"
            classname = tc.attrib.get("classname") or ""
            time_sec = float(tc.attrib.get("time") or 0.0)

            # Reconstruct workspace-relative file path and optional class prefix
            parts = [p for p in classname.split(".") if p]
            rel_file = ""
            class_parts: list[str] = []
            for idx in range(len(parts), 0, -1):
                candidate = Path(*parts[:idx]).with_suffix(".py")
                if (workspace_root / candidate).is_file():
                    rel_file = candidate.as_posix()
                    class_parts = parts[idx:]
                    break
            if not rel_file and parts:
                rel_file = f"{parts[0]}.py"
                class_parts = parts[1:]

            display_name = "::".join([*class_parts, name]) if class_parts else name
            node_id = f"{rel_file}::{display_name}" if rel_file else display_name
            if rel_file and rel_file not in line_cache:
                line_cache[rel_file] = _extract_test_lines(workspace_root / rel_file)
            base_name = display_name.split("[", 1)[0]
            lineno = line_cache.get(rel_file, {}).get(base_name) or line_cache.get(
                rel_file, {}
            ).get(name.split("[", 1)[0])

            outcome: Literal["passed", "failed", "skipped", "error"] = "passed"
            message: str | None = None
            tb_file: str | None = None
            tb_line: int | None = None

            failure_el = tc.find("failure")
            error_el = tc.find("error")
            skipped_el = tc.find("skipped")

            if failure_el is not None:
                outcome = "failed"
                message = failure_el.attrib.get("message") or "Test failed"
                tb_file, tb_line = _extract_traceback_location(
                    failure_el.text or "",
                    workspace_root,
                )
            elif error_el is not None:
                outcome = "error"
                message = error_el.attrib.get("message") or "Test error"
                tb_file, tb_line = _extract_traceback_location(
                    error_el.text or "",
                    workspace_root,
                )
            elif skipped_el is not None:
                outcome = "skipped"
                message = skipped_el.attrib.get("message") or "Skipped"

            cases.append(
                PytestTestCase(
                    node_id=node_id,
                    name=display_name,
                    file=rel_file,
                    line=lineno,
                    outcome=outcome,
                    duration_ms=round(time_sec * 1000.0, 2),
                    message=message,
                    traceback_file=tb_file,
                    traceback_line=tb_line,
                )
            )
        return cases

    async def run_coverage(
        self,
        workspace_root: Path,
        python_executable: str,
    ) -> PytestCoverageResponse:
        """Run pytest under Python's built-in trace module for zero-dep line coverage."""
        root = workspace_root.resolve()
        script = (
            "import dis, json, pathlib, sys, trace, pytest\n"
            "root = pathlib.Path(sys.argv[1]).resolve()\n"
            "skip = {'.git', '.venv', 'venv', 'node_modules', '__pycache__', '.pytest_cache'}\n"
            "tracer = trace.Trace(count=1, trace=0)\n"
            "tracer.runfunc(pytest.main, ['-q'])\n"
            "counts = tracer.results().counts\n"
            "hit_by_file = {}\n"
            "for (fname, lineno), hits in counts.items():\n"
            "    if hits <= 0:\n"
            "        continue\n"
            "    p = pathlib.Path(fname).resolve()\n"
            "    if p.is_relative_to(root) and not any(s in p.parts for s in skip):\n"
            "        rel = p.relative_to(root).as_posix()\n"
            "        hit_by_file.setdefault(rel, set()).add(lineno)\n"
            "files_out = []\n"
            "for py in sorted(root.rglob('*.py')):\n"
            "    if any(s in py.parts for s in skip):\n"
            "        continue\n"
            "    rel = py.relative_to(root).as_posix()\n"
            "    if rel.startswith('tests/') or py.name.startswith('test_'):\n"
            "        continue\n"
            "    try:\n"
            "        src = py.read_text(encoding='utf-8', errors='replace')\n"
            "        code = compile(src, str(py), 'exec')\n"
            "    except Exception:\n"
            "        continue\n"
            "    exec_lines = set()\n"
            "    stack = [code]\n"
            "    while stack:\n"
            "        c = stack.pop()\n"
            "        for _, ln in dis.findlinestarts(c):\n"
            "            if ln and ln > 0:\n"
            "                exec_lines.add(ln)\n"
            "        for const in c.co_consts:\n"
            "            if isinstance(const, type(code)):\n"
            "                stack.append(const)\n"
            "    if not exec_lines:\n"
            "        continue\n"
            "    covered = exec_lines & hit_by_file.get(rel, set())\n"
            "    missing = sorted(exec_lines - covered)\n"
            "    pct = round((len(covered) / len(exec_lines)) * 100.0, 1)\n"
            "    files_out.append({\n"
            "        'path': rel,\n"
            "        'covered_lines': len(covered),\n"
            "        'total_lines': len(exec_lines),\n"
            "        'percent': pct,\n"
            "        'missing_lines': missing[:50],\n"
            "    })\n"
            "print('__PYFORGE_COV__' + json.dumps(files_out))\n"
        )
        proc = await asyncio.create_subprocess_exec(
            python_executable,
            "-c",
            script,
            str(root),
            cwd=str(root),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        try:
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=60.0)
        except TimeoutError:
            proc.kill()
            await proc.wait()
            return PytestCoverageResponse(ok=False, error="Coverage run timed out after 60s")

        out_text = stdout.decode("utf-8", errors="replace")
        err_text = stderr.decode("utf-8", errors="replace")
        if "No module named pytest" in err_text:
            return PytestCoverageResponse(ok=False, error="pytest is not installed in active env")

        marker = "__PYFORGE_COV__"
        cov_line = next(
            (ln[len(marker) :] for ln in out_text.splitlines() if ln.startswith(marker)),
            None,
        )
        if cov_line is None:
            return PytestCoverageResponse(
                ok=False,
                error=err_text.strip() or "Could not compute coverage data",
            )

        raw_files = json.loads(cov_line)
        files = [FileCoverageInfo(**item) for item in raw_files]
        total_lines = sum(f.total_lines for f in files)
        total_cov = sum(f.covered_lines for f in files)
        overall = round((total_cov / total_lines) * 100.0, 1) if total_lines > 0 else 0.0
        return PytestCoverageResponse(ok=True, overall_percent=overall, files=files)
