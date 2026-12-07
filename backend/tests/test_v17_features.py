"""Tests for v1.7.0 Docker / Compose management endpoints and validation."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _make_client(tmp_path: Path, token: str = "v17-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_docker_status_and_validation(tmp_path: Path) -> None:
    ws = tmp_path / "docker_ws"
    ws.mkdir()
    (ws / "compose.yaml").write_text("services: {}\n", encoding="utf-8")
    headers = {"Authorization": "Bearer v17-tok"}

    with _make_client(tmp_path) as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(ws)},
            headers=headers,
        ).status_code == 200

        st = client.get("/api/docker/status", headers=headers)
        assert st.status_code == 200
        assert st.json()["has_compose"] is True

        bad_id = client.post("/api/docker/container/;rm/start", headers=headers)
        assert bad_id.status_code == 400

        bad_act = client.post("/api/docker/container/abc123/nuke", headers=headers)
        assert bad_act.status_code == 400

        bad_compose = client.post("/api/docker/compose/invalid", headers=headers)
        assert bad_compose.status_code == 400


def test_docker_missing_cli_and_missing_compose(tmp_path: Path, monkeypatch) -> None:
    ws = tmp_path / "plain_ws"
    ws.mkdir()
    headers = {"Authorization": "Bearer v17-tok"}
    monkeypatch.setattr("shutil.which", lambda _name: None)

    with _make_client(tmp_path) as client:
        assert (
            client.post(
                "/api/workspace/open",
                json={"path": str(ws)},
                headers=headers,
            ).status_code
            == 200
        )

        st = client.get("/api/docker/status", headers=headers)
        assert st.status_code == 200
        body = st.json()
        assert body["available"] is False
        assert body["has_compose"] is False
        assert "not installed" in (body["error"] or "").lower()

        comp = client.post("/api/docker/compose/up", headers=headers)
        assert comp.status_code == 200
        assert comp.json()["ok"] is False
