"""Tests for active Python environment package listing and validation."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _make_client(tmp_path: Path, token: str = "env-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_list_env_packages_and_reject_invalid_install(tmp_path: Path) -> None:
    headers = {"Authorization": "Bearer env-tok"}
    with _make_client(tmp_path) as client:
        res = client.get("/api/envs/packages", headers=headers)
        assert res.status_code == 200
        body = res.json()
        assert body["executable"]
        names = {p["name"].lower() for p in body["packages"]}
        assert "fastapi" in names
        assert "pytest" in names

        # Reject flag injection / invalid package spec
        bad = client.post(
            "/api/envs/install",
            json={"package": "--index-url=http://evil.example"},
            headers=headers,
        )
        assert bad.status_code == 400

        # Catalog lists popular packages with installed status
        cat = client.get("/api/envs/catalog", headers=headers)
        assert cat.status_code == 200
        cat_items = cat.json()
        assert any(item["name"] == "fastapi" and item["installed"] is True for item in cat_items)
        assert any(item["name"] == "pytest" and item["installed"] is True for item in cat_items)

        # Upgrade and uninstall also validate package spec
        bad_up = client.post(
            "/api/envs/upgrade",
            json={"package": "--bad-flag"},
            headers=headers,
        )
        assert bad_up.status_code == 400

        bad_un = client.post(
            "/api/envs/uninstall",
            json={"package": ";rm -rf"},
            headers=headers,
        )
        assert bad_un.status_code == 400
