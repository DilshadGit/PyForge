"""Tests for v1.5.0 workspace Ruff fix, requirements.txt export, and AI explainer."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _make_client(tmp_path: Path, token: str = "v15-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_workspace_ruff_and_requirements_export(tmp_path: Path) -> None:
    workspace = tmp_path / "ws"
    workspace.mkdir()
    target = workspace / "sample.py"
    target.write_text("import os\n\nx = 1\n", encoding="utf-8")
    headers = {"Authorization": "Bearer v15-tok"}

    with _make_client(tmp_path) as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        chk = client.post("/api/ruff/workspace-check", headers=headers)
        assert chk.status_code == 200
        assert chk.json()["issue_count"] >= 1

        fix = client.post("/api/ruff/workspace-fix", headers=headers)
        assert fix.status_code == 200
        assert fix.json()["fixed"] is True
        assert fix.json()["issue_count"] == 0
        assert "import os" not in target.read_text(encoding="utf-8")

        exp = client.post("/api/envs/export-requirements", headers=headers)
        assert exp.status_code == 200
        assert exp.json()["ok"] is True
        assert (workspace / "requirements.txt").exists()


def test_ai_explain_validation_for_missing_openai_key(tmp_path: Path) -> None:
    headers = {"Authorization": "Bearer v15-tok"}
    with _make_client(tmp_path) as client:
        res = client.post(
            "/api/ai/explain",
            json={
                "error_text": "ZeroDivisionError: division by zero",
                "provider": "openai",
                "model": "gpt-4o-mini",
                "api_key": "",
            },
            headers=headers,
        )
        assert res.status_code == 200
        body = res.json()
        assert body["ok"] is False
        assert "API key is required" in (body["error"] or "")
