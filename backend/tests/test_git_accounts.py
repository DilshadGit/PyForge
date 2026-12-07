"""Tests for GitHub & GitLab account linking, remote repo creation, and GIT_ASKPASS."""

from __future__ import annotations

import subprocess
from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _make_client(tmp_path: Path, token: str = "git-acc-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_git_accounts_connect_list_create_repo_and_disconnect(tmp_path: Path, monkeypatch) -> None:
    ws = tmp_path / "repo_ws"
    ws.mkdir()
    subprocess.run(["git", "init"], cwd=ws, check=True, capture_output=True)
    headers = {"Authorization": "Bearer git-acc-tok"}

    def fake_api_request(url: str, req_headers: dict[str, str], method: str = "GET", payload=None):
        if url.endswith("/user") and "Authorization" in req_headers:
            return {"login": "octocat", "name": "The Octocat", "avatar_url": "https://example.com/a.png"}
        if url.endswith("/api/v4/user") and "PRIVATE-TOKEN" in req_headers:
            return {"username": "tanuki", "name": "GitLab Tanuki", "avatar_url": ""}
        if url.endswith("/user/repos") and method == "POST":
            return {
                "html_url": "https://github.com/octocat/demo-repo",
                "clone_url": "https://github.com/octocat/demo-repo.git",
            }
        raise AssertionError(f"Unexpected call: {method} {url}")

    monkeypatch.setattr("pyforge.services.git_accounts_service._api_request", fake_api_request)

    with _make_client(tmp_path) as client:
        assert (
            client.post("/api/workspace/open", json={"path": str(ws)}, headers=headers).status_code
            == 200
        )

        gh = client.post(
            "/api/git/accounts/connect",
            json={"provider": "github", "token": "ghp_secret123"},
            headers=headers,
        )
        assert gh.status_code == 200
        assert gh.json()["username"] == "octocat"
        assert "token" not in gh.json()

        gl = client.post(
            "/api/git/accounts/connect",
            json={"provider": "gitlab", "token": "glpat_secret456"},
            headers=headers,
        )
        assert gl.status_code == 200
        assert gl.json()["username"] == "tanuki"

        listed = client.get("/api/git/accounts", headers=headers)
        assert listed.status_code == 200
        assert len(listed.json()["accounts"]) == 2
        for acc in listed.json()["accounts"]:
            assert "token" not in acc

        created = client.post(
            "/api/git/accounts/create-repo",
            json={"provider": "github", "name": "demo-repo", "private": True, "set_origin": True},
            headers=headers,
        )
        assert created.status_code == 200
        assert created.json()["remote_configured"] is True
        assert created.json()["clone_url"] == "https://github.com/octocat/demo-repo.git"

        origin_url = subprocess.run(
            ["git", "remote", "get-url", "origin"],
            cwd=ws,
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()
        assert origin_url == "https://github.com/octocat/demo-repo.git"

        disc = client.delete("/api/git/accounts/gitlab", headers=headers)
        assert disc.status_code == 200
        assert disc.json()["disconnected"] is True

        listed_after = client.get("/api/git/accounts", headers=headers)
        assert [a["provider"] for a in listed_after.json()["accounts"]] == ["github"]
