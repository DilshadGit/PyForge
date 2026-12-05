"""Tests for opt-in crash reporting and update check APIs."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app
from pyforge.services.diagnostics_service import (
    MAX_CRASH_ENTRIES,
    CrashLogService,
    is_newer_version,
)


def _make_client(tmp_path: Path, token: str = "diag-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_semver_comparison() -> None:
    assert is_newer_version("0.2.0", "0.1.0") is True
    assert is_newer_version("v1.0.0", "0.9.0") is True
    assert is_newer_version("0.1.0", "0.1.0") is False
    assert is_newer_version("0.0.9", "0.1.0") is False


def test_crash_log_service_ring_cap(tmp_path: Path) -> None:
    svc = CrashLogService(tmp_path / "crashes.jsonl")
    for i in range(MAX_CRASH_ENTRIES + 15):
        svc.record("backend", f"err-{i}")
    reports = svc.list_reports()
    assert len(reports) == MAX_CRASH_ENTRIES
    assert reports[0].message == f"err-{MAX_CRASH_ENTRIES + 14}"


def test_opt_in_crash_reporting_api(tmp_path: Path) -> None:
    headers = {"Authorization": "Bearer diag-tok"}
    with _make_client(tmp_path) as client:
        # Disabled by default
        res_disabled = client.post(
            "/api/diagnostics/crashes",
            json={"source": "frontend", "message": "boom", "stack": "trace"},
            headers=headers,
        )
        assert res_disabled.status_code == 200
        assert res_disabled.json()["recorded"] is False

        # Enable opt-in crash reporting
        settings_res = client.get("/api/settings", headers=headers)
        assert settings_res.status_code == 200
        payload = settings_res.json()
        payload["crash_reporting_enabled"] = True
        assert client.put("/api/settings", json=payload, headers=headers).status_code == 200

        res_recorded = client.post(
            "/api/diagnostics/crashes",
            json={
                "source": "frontend",
                "message": "TypeError: x is undefined",
                "stack": "at App.tsx:10",
                "context": {"boundary": "root"},
            },
            headers=headers,
        )
        assert res_recorded.status_code == 200
        assert res_recorded.json()["recorded"] is True

        listed = client.get("/api/diagnostics/crashes", headers=headers)
        assert listed.status_code == 200
        data = listed.json()
        assert data["enabled"] is True
        assert len(data["reports"]) == 1
        assert data["reports"][0]["message"] == "TypeError: x is undefined"

        cleared = client.delete("/api/diagnostics/crashes", headers=headers)
        assert cleared.status_code == 200
        assert cleared.json()["reports"] == []


def test_update_check_api_handles_release_and_offline(tmp_path: Path) -> None:
    headers = {"Authorization": "Bearer diag-tok"}
    with (
        _make_client(tmp_path) as client,
        patch(
            "pyforge.services.diagnostics_service.UpdateCheckService._fetch_sync"
        ) as mock_fetch,
    ):
        mock_fetch.return_value = {
            "current_version": "0.1.0",
            "latest_version": "1.0.0",
            "update_available": True,
            "release_url": "https://github.com/DilshadGit/PyForge/releases/tag/v1.0.0",
            "release_notes": "v1.0.0 release",
            "checked_at": "2026-12-05T00:00:00Z",
            "error": None,
        }
        res = client.get("/api/updates/check?force=true", headers=headers)
        assert res.status_code == 200
        body = res.json()
        assert body["update_available"] is True
        assert body["latest_version"] == "1.0.0"
