"""Async Ruff linting and formatting service."""

from __future__ import annotations

import asyncio
import json
import shutil
import sys
from pathlib import Path
from typing import Any

from pyforge.schemas import (
    LintDiagnostic,
    RuffCheckResponse,
    RuffFixResponse,
    RuffFormatResponse,
    RuffWorkspaceResponse,
)
from pyforge.services.fs_service import FileSystemService


class RuffService:
    """Runs ruff check and ruff format via stdin/stdout for fast live feedback."""

    def __init__(self, fs_service: FileSystemService) -> None:
        self._fs_service = fs_service

    @staticmethod
    def find_ruff() -> str | None:
        sibling = Path(sys.executable).parent / "ruff"
        if sibling.exists():
            return str(sibling)
        return shutil.which("ruff")

    @staticmethod
    async def _run_ruff(
        ruff_bin: str,
        args: list[str],
        workspace_root: Path,
        content: str,
    ) -> tuple[int | None, bytes]:
        proc = await asyncio.create_subprocess_exec(
            ruff_bin,
            *args,
            cwd=str(workspace_root.resolve()),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await asyncio.wait_for(
            proc.communicate(content.encode("utf-8")),
            timeout=10.0,
        )
        return proc.returncode, stdout

    async def check(
        self,
        workspace_root: Path,
        rel_path: str,
        content: str,
    ) -> RuffCheckResponse:
        target = self._fs_service.resolve_safe(workspace_root, rel_path)
        normalized = target.relative_to(workspace_root.resolve()).as_posix()
        ruff_bin = self.find_ruff()
        if ruff_bin is None:
            return RuffCheckResponse(path=normalized, diagnostics=[], available=False)

        proc = await asyncio.create_subprocess_exec(
            ruff_bin,
            "check",
            "--output-format=json",
            "--no-fix",
            "--stdin-filename",
            str(target),
            "-",
            cwd=str(workspace_root.resolve()),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await asyncio.wait_for(
            proc.communicate(content.encode("utf-8")),
            timeout=10.0,
        )

        raw = stdout.decode("utf-8", errors="replace").strip()
        if not raw:
            return RuffCheckResponse(path=normalized, diagnostics=[], available=True)

        try:
            items: list[dict[str, Any]] = json.loads(raw)
        except json.JSONDecodeError:
            return RuffCheckResponse(path=normalized, diagnostics=[], available=True)

        diagnostics: list[LintDiagnostic] = []
        for item in items:
            code = str(item.get("code") or "RUFF")
            loc = item.get("location") or {}
            end_loc = item.get("end_location") or loc
            severity = "error" if code.startswith(("E9", "F82", "F83", "SYNTAX")) else "warning"
            diagnostics.append(
                LintDiagnostic(
                    code=code,
                    message=str(item.get("message") or ""),
                    severity=severity,
                    line=max(1, int(loc.get("row", 1))),
                    col=max(1, int(loc.get("column", 1))),
                    end_line=max(1, int(end_loc.get("row", loc.get("row", 1)))),
                    end_col=max(1, int(end_loc.get("column", loc.get("column", 1)))),
                    fixable=item.get("fix") is not None,
                )
            )

        return RuffCheckResponse(path=normalized, diagnostics=diagnostics, available=True)

    async def format_code(
        self,
        workspace_root: Path,
        rel_path: str,
        content: str,
    ) -> RuffFormatResponse:
        target = self._fs_service.resolve_safe(workspace_root, rel_path)
        normalized = target.relative_to(workspace_root.resolve()).as_posix()
        ruff_bin = self.find_ruff()
        if ruff_bin is None:
            return RuffFormatResponse(
                path=normalized,
                content=content,
                changed=False,
                available=False,
            )

        proc = await asyncio.create_subprocess_exec(
            ruff_bin,
            "format",
            "--stdin-filename",
            str(target),
            "-",
            cwd=str(workspace_root.resolve()),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await asyncio.wait_for(
            proc.communicate(content.encode("utf-8")),
            timeout=10.0,
        )
        if proc.returncode != 0:
            return RuffFormatResponse(
                path=normalized,
                content=content,
                changed=False,
                available=True,
            )

        formatted = stdout.decode("utf-8", errors="replace")
        return RuffFormatResponse(
            path=normalized,
            content=formatted,
            changed=formatted != content,
            available=True,
        )

    async def fix_code(
        self,
        workspace_root: Path,
        rel_path: str,
        content: str,
    ) -> RuffFixResponse:
        """Apply safe Ruff auto-fixes via stdin/stdout and return updated diagnostics."""
        target = self._fs_service.resolve_safe(workspace_root, rel_path)
        normalized = target.relative_to(workspace_root.resolve()).as_posix()
        ruff_bin = self.find_ruff()
        if ruff_bin is None:
            return RuffFixResponse(
                path=normalized,
                content=content,
                changed=False,
                diagnostics=[],
                available=False,
            )

        returncode, stdout = await self._run_ruff(
            ruff_bin,
            ["check", "--fix", "--stdin-filename", str(target), "-"],
            workspace_root,
            content,
        )
        if returncode not in (0, 1):
            check_res = await self.check(workspace_root, rel_path, content)
            return RuffFixResponse(
                path=normalized,
                content=content,
                changed=False,
                diagnostics=check_res.diagnostics,
                available=True,
            )

        fixed = stdout.decode("utf-8", errors="replace")
        if not fixed and content:
            fixed = content
        check_res = await self.check(workspace_root, rel_path, fixed)
        return RuffFixResponse(
            path=normalized,
            content=fixed,
            changed=fixed != content,
            diagnostics=check_res.diagnostics,
            available=True,
        )

    async def check_workspace(
        self,
        workspace_root: Path,
        fix: bool = False,
    ) -> RuffWorkspaceResponse:
        """Run Ruff check (and optional --fix) across the entire workspace."""
        ruff_bin = self.find_ruff()
        if ruff_bin is None:
            return RuffWorkspaceResponse(available=False, fixed=fix, issue_count=0, output="")

        args = ["check"]
        if fix:
            args.append("--fix")
        args.extend(["--output-format=json", "."])
        proc = await asyncio.create_subprocess_exec(
            ruff_bin,
            *args,
            cwd=str(workspace_root.resolve()),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=30.0)
        raw = stdout.decode("utf-8", errors="replace").strip()
        items: list[dict[str, Any]] = []
        if raw:
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    items = parsed
            except json.JSONDecodeError:
                items = []
        summary = (
            f"{len(items)} issue(s) remaining"
            if fix
            else f"Found {len(items)} issue(s) in workspace"
        )
        if not items and stderr:
            err_text = stderr.decode("utf-8", errors="replace").strip()
            if err_text:
                summary = err_text.splitlines()[-1]
        return RuffWorkspaceResponse(
            available=True,
            fixed=fix,
            issue_count=len(items),
            output=summary,
        )
