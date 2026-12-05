"""Project-wide search (ripgrep with pure-Python fallback) and file indexer."""

from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
from pathlib import Path
from typing import Any

from pyforge.schemas import (
    FileIndexResponse,
    SearchMatch,
    SearchReplaceFileResult,
    SearchReplaceRequest,
    SearchReplaceResponse,
    SearchRequest,
    SearchResponse,
)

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

    def replace_all(
        self,
        workspace_root: Path,
        request: SearchReplaceRequest,
    ) -> SearchReplaceResponse:
        root = workspace_root.resolve()
        flags = 0 if request.case_sensitive else re.IGNORECASE
        pattern_text = request.query if request.is_regex else re.escape(request.query)
        pattern = re.compile(pattern_text, flags)

        candidates: list[Path] = []
        if request.paths is not None:
            seen: set[Path] = set()
            for rel_path in request.paths:
                resolved = (root / rel_path).resolve()
                if not resolved.is_relative_to(root) or resolved == root:
                    raise ValueError(f"Path escapes workspace root: {rel_path}")
                if resolved.is_file() and resolved not in seen:
                    seen.add(resolved)
                    candidates.append(resolved)
        else:
            for dirpath, dirnames, filenames in os.walk(root):
                dirnames[:] = sorted(
                    d for d in dirnames if d not in IGNORED_DIRS and not d.startswith(".")
                )
                for filename in sorted(filenames):
                    if filename.startswith("."):
                        continue
                    candidates.append(Path(dirpath) / filename)

        results: list[SearchReplaceFileResult] = []
        total_replacements = 0
        literal_replace = request.replace

        for full in candidates:
            try:
                if full.stat().st_size > MAX_SCAN_FILE_BYTES:
                    continue
                original = full.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue

            if request.is_regex:
                updated, count = pattern.subn(literal_replace, original)
            else:
                updated, count = pattern.subn(lambda _m: literal_replace, original)

            if count > 0 and updated != original:
                full.write_text(updated, encoding="utf-8")
                rel = full.relative_to(root).as_posix()
                results.append(SearchReplaceFileResult(path=rel, replacements=count))
                total_replacements += count

        return SearchReplaceResponse(
            query=request.query,
            replace=request.replace,
            files_changed=len(results),
            total_replacements=total_replacements,
            results=results,
        )
