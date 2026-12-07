"""Tests for v1.9.0 stack presets, new project templates, and system tools health check."""

from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _client_and_headers(tmp_path: Path) -> tuple[TestClient, dict[str, str]]:
    workspace = tmp_path / "ws"
    workspace.mkdir()
    settings = Settings(
        token="test-token",
        data_dir=tmp_path / "data",
        default_workspace=workspace,
    )
    app = create_app(settings)
    return TestClient(app), {"Authorization": "Bearer test-token"}


def test_env_presets_and_tools_health(tmp_path: Path) -> None:
    client, headers = _client_and_headers(tmp_path)
    with client:
        presets_res = client.get("/api/envs/presets", headers=headers)
        assert presets_res.status_code == 200
        presets = presets_res.json()
        preset_ids = {p["id"] for p in presets}
        assert {"ml", "database", "devops", "web"}.issubset(preset_ids)

        tools_res = client.get("/api/health/tools", headers=headers)
        assert tools_res.status_code == 200
        tools = tools_res.json()
        tool_names = {t["name"] for t in tools}
        assert {"git", "ruff", "pytest", "debugpy"}.issubset(tool_names)

        templates_res = client.get("/api/workspace/templates", headers=headers)
        assert templates_res.status_code == 200
        template_ids = {t["id"] for t in templates_res.json()}
        assert {"ml", "postgres-api"}.issubset(template_ids)
