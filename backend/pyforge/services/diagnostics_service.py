"""Opt-in local crash log service and GitHub release update checker."""

from __future__ import annotations

import asyncio
import json
import re
import time
import urllib.error
import urllib.request
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

from pyforge import __version__
from pyforge.schemas import CrashReportEntry, UpdateCheckResponse

MAX_CRASH_ENTRIES = 100
UPDATE_CACHE_TTL_SECONDS = 900.0
DEFAULT_RELEASES_URL = "https://api.github.com/repos/DilshadGit/PyForge/releases/latest"


def _parse_semver(version: str) -> tuple[int, ...]:
    cleaned = version.strip().lstrip("vV")
    parts: list[int] = []
    for token in re.split(r"[.\-+]", cleaned):
        if token.isdigit():
            parts.append(int(token))
        else:
            break
    return tuple(parts) if parts else (0,)


def is_newer_version(latest: str, current: str) -> bool:
    return _parse_semver(latest) > _parse_semver(current)


class CrashLogService:
    """Stores opt-in crash reports in a bounded local JSONL file."""

    def __init__(self, log_path: Path) -> None:
        self._log_path = log_path
        self._log_path.parent.mkdir(parents=True, exist_ok=True)

    @property
    def log_path(self) -> Path:
        return self._log_path

    def record(
        self,
        source: Literal["frontend", "backend"],
        message: str,
        stack: str = "",
        context: dict[str, str] | None = None,
    ) -> CrashReportEntry:
        entry = CrashReportEntry(
            id=uuid.uuid4().hex[:12],
            timestamp=datetime.now(UTC).isoformat(),
            source=source,
            message=message[:4000],
            stack=stack[:16000],
            context=context or {},
        )
        entries = self._read_raw()
        entries.append(entry)
        if len(entries) > MAX_CRASH_ENTRIES:
            entries = entries[-MAX_CRASH_ENTRIES:]
        lines = [item.model_dump_json() for item in entries]
        self._log_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
        return entry

    def list_reports(self) -> list[CrashReportEntry]:
        entries = self._read_raw()
        entries.reverse()
        return entries

    def clear(self) -> None:
        if self._log_path.exists():
            self._log_path.write_text("", encoding="utf-8")

    def _read_raw(self) -> list[CrashReportEntry]:
        if not self._log_path.exists():
            return []
        entries: list[CrashReportEntry] = []
        for raw_line in self._log_path.read_text(encoding="utf-8", errors="replace").splitlines():
            line = raw_line.strip()
            if not line:
                continue
            try:
                entries.append(CrashReportEntry.model_validate_json(line))
            except Exception:
                continue
        return entries


class UpdateCheckService:
    """Checks GitHub Releases for newer PyForge versions with caching and offline fallback."""

    def __init__(self, release_api_url: str = DEFAULT_RELEASES_URL) -> None:
        self._release_api_url = release_api_url
        self._cached: UpdateCheckResponse | None = None
        self._cached_at: float = 0.0

    async def check(self, force: bool = False) -> UpdateCheckResponse:
        now = time.monotonic()
        if (
            not force
            and self._cached is not None
            and (now - self._cached_at) < UPDATE_CACHE_TTL_SECONDS
        ):
            return self._cached

        result = await asyncio.to_thread(self._fetch_sync)
        self._cached = result
        self._cached_at = now
        return result

    def _fetch_sync(self) -> UpdateCheckResponse:
        checked_at = datetime.now(UTC).isoformat()
        req = urllib.request.Request(
            self._release_api_url,
            headers={
                "Accept": "application/vnd.github+json",
                "User-Agent": f"PyForge/{__version__}",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=4.0) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
            return UpdateCheckResponse(
                current_version=__version__,
                latest_version=None,
                update_available=False,
                release_url=None,
                release_notes=None,
                checked_at=checked_at,
                error=str(exc),
            )

        tag = str(payload.get("tag_name") or "").strip()
        latest = tag.lstrip("vV") if tag else None
        html_url = payload.get("html_url")
        body = payload.get("body")
        available = bool(latest and is_newer_version(latest, __version__))
        return UpdateCheckResponse(
            current_version=__version__,
            latest_version=latest,
            update_available=available,
            release_url=str(html_url) if html_url else None,
            release_notes=str(body)[:2000] if body else None,
            checked_at=checked_at,
            error=None,
        )
