"""Async Ruff linting and formatting service."""

from __future__ import annotations

import asyncio
import json
import shutil
import sys
from pathlib import Path
from typing import Any

from pyforge.schemas import LintDiagnostic, RuffCheckResponse, RuffFormatResponse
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
