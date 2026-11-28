"""Project-wide search (ripgrep with pure-Python fallback) and file indexer."""

from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
from pathlib import Path
from typing import Any

from pyforge.schemas import FileIndexResponse, SearchMatch, SearchRequest, SearchResponse

IGNORED_DIRS = frozenset(
    {
        ".git",
        "__pycache__",
        ".pytest_cache",
        ".ruff_cache",
        ".mypy_cache",
        "node_modules",
        ".venv",
        "venv",
        "dist",
        "build",
        "target",
        ".pyforge",
    }
)

MAX_SCAN_FILE_BYTES = 1_000_000


class SearchService:
    """Provides fast workspace-wide text/regex search and flat file indexing."""

    def list_files(self, workspace_root: Path, limit: int = 2000) -> FileIndexResponse:
        root = workspace_root.resolve()
        files: list[str] = []
        truncated = False

        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = sorted(
                d for d in dirnames if d not in IGNORED_DIRS and not d.startswith(".")
            )
            for filename in sorted(filenames):
                if filename.startswith("."):
                    continue
                full = Path(dirpath) / filename
                rel = full.relative_to(root).as_posix()
                files.append(rel)
                if len(files) >= limit:
                    truncated = True
                    return FileIndexResponse(files=files, truncated=truncated)

        return FileIndexResponse(files=files, truncated=truncated)

    async def search(self, workspace_root: Path, request: SearchRequest) -> SearchResponse:
        rg_bin = shutil.which("rg")
        if rg_bin is not None:
            return await self._search_ripgrep(rg_bin, workspace_root.resolve(), request)
        return await asyncio.to_thread(self._search_python, workspace_root.resolve(), request)

    async def _search_ripgrep(
        self,
        rg_bin: str,
        root: Path,
        request: SearchRequest,
    ) -> SearchResponse:
        cmd = [rg_bin, "--json", "--line-number", "--column"]
        if not request.case_sensitive:
            cmd.append("--ignore-case")
        if not request.is_regex:
            cmd.append("--fixed-strings")
        for ignored in sorted(IGNORED_DIRS):
            cmd.extend(["--glob", f"!{ignored}/**"])
        cmd.extend(["--", request.query, str(root)])

        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=15.0)

        matches: list[SearchMatch] = []
        truncated = False
        for line in stdout.decode("utf-8", errors="replace").splitlines():
            try:
                event: dict[str, Any] = json.loads(line)
            except json.JSONDecodeError:
                continue
            if event.get("type") != "match":
                continue
            data = event.get("data") or {}
            raw_path = (data.get("path") or {}).get("text")
            if not raw_path:
                continue
            try:
                rel = Path(raw_path).resolve().relative_to(root).as_posix()
            except ValueError:
                rel = raw_path
            line_num = int(data.get("line_number", 1))
            submatches = data.get("submatches") or []
            col = int(submatches[0].get("start", 0)) + 1 if submatches else 1
            text = str((data.get("lines") or {}).get("text") or "").rstrip("\r\n")
            matches.append(SearchMatch(path=rel, line=line_num, col=col, text=text[:300]))
            if len(matches) >= request.max_results:
                truncated = True
                break

        return SearchResponse(
            query=request.query,
            matches=matches,
            truncated=truncated,
            engine="ripgrep",
        )

    def _search_python(self, root: Path, request: SearchRequest) -> SearchResponse:
        flags = 0 if request.case_sensitive else re.IGNORECASE
        pattern_text = request.query if request.is_regex else re.escape(request.query)
        pattern = re.compile(pattern_text, flags)

        matches: list[SearchMatch] = []
        truncated = False

        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = sorted(
                d for d in dirnames if d not in IGNORED_DIRS and not d.startswith(".")
            )
            for filename in sorted(filenames):
                if filename.startswith("."):
                    continue
                full = Path(dirpath) / filename
                try:
                    if full.stat().st_size > MAX_SCAN_FILE_BYTES:
                        continue
                    text = full.read_text(encoding="utf-8")
                except (OSError, UnicodeDecodeError):
                    continue

                rel = full.relative_to(root).as_posix()
                for line_idx, line_content in enumerate(text.splitlines(), start=1):
                    found = pattern.search(line_content)
                    if found is None:
                        continue
                    matches.append(
                        SearchMatch(
                            path=rel,
                            line=line_idx,
                            col=found.start() + 1,
                            text=line_content[:300],
                        )
                    )
                    if len(matches) >= request.max_results:
                        truncated = True
                        return SearchResponse(
                            query=request.query,
                            matches=matches,
                            truncated=truncated,
                            engine="python",
                        )

        return SearchResponse(
            query=request.query,
            matches=matches,
            truncated=truncated,
            engine="python",
        )
