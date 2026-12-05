"""Tests for Git pull, push, and hunk-level staging endpoints."""

from __future__ import annotations

import subprocess
from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _git(cwd: Path, *args: str) -> str:
    res = subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        check=True,
        capture_output=True,
        text=True,
    )
    return res.stdout


def _make_client(tmp_path: Path, token: str = "git-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_git_stage_hunk_and_unstage_hunk(tmp_path: Path) -> None:
    repo = tmp_path / "repo"
    repo.mkdir()
    _git(repo, "init")
    _git(repo, "config", "user.email", "pyforge@example.com")
    _git(repo, "config", "user.name", "PyForge")

    lines = [f"line {i}" for i in range(1, 25)]
    target = repo / "notes.txt"
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    _git(repo, "add", "notes.txt")
    _git(repo, "commit", "-m", "initial")

    # Modify two distant hunks
    lines[1] = "line 2 modified"
    lines[22] = "line 23 modified"
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")

    headers = {"Authorization": "Bearer git-tok"}
    with _make_client(tmp_path) as client:
        assert (
            client.post(
                "/api/workspace/open", json={"path": str(repo)}, headers=headers
            ).status_code
            == 200
        )

        diff_res = client.get("/api/git/diff?path=notes.txt&staged=false", headers=headers)
        assert diff_res.status_code == 200
        raw_diff = diff_res.json()["diff"]

        # Extract header + first hunk only
        raw_lines = raw_diff.splitlines()
        hunk_starts = [i for i, ln in enumerate(raw_lines) if ln.startswith("@@")]
        assert len(hunk_starts) == 2
        first_hunk_patch = (
            "\n".join(raw_lines[: hunk_starts[0]] + raw_lines[hunk_starts[0] : hunk_starts[1]])
            + "\n"
        )

        staged = client.post(
            "/api/git/stage-hunk",
            json={"patch": first_hunk_patch, "reverse": False},
            headers=headers,
        )
        assert staged.status_code == 200
        entry = next(c for c in staged.json()["changes"] if c["path"] == "notes.txt")
        assert entry["staged"] is True
        assert entry["unstaged"] is True

        # Unstage the same hunk
        unstaged = client.post(
            "/api/git/stage-hunk",
            json={"patch": first_hunk_patch, "reverse": True},
            headers=headers,
        )
        assert unstaged.status_code == 200
        entry_after = next(c for c in unstaged.json()["changes"] if c["path"] == "notes.txt")
        assert entry_after["staged"] is False
        assert entry_after["unstaged"] is True


def test_git_push_and_pull_with_bare_remote(tmp_path: Path) -> None:
    remote = tmp_path / "remote.git"
    remote.mkdir()
    _git(remote, "init", "--bare")

    repo_a = tmp_path / "repo_a"
    _git(tmp_path, "clone", str(remote), str(repo_a))
    _git(repo_a, "config", "user.email", "pyforge@example.com")
    _git(repo_a, "config", "user.name", "PyForge")
    (repo_a / "hello.py").write_text("print('v1')\n", encoding="utf-8")
    _git(repo_a, "add", "hello.py")
    _git(repo_a, "commit", "-m", "v1")
    _git(repo_a, "push", "-u", "origin", "HEAD")

    repo_b = tmp_path / "repo_b"
    _git(tmp_path, "clone", str(remote), str(repo_b))
    _git(repo_b, "config", "user.email", "pyforge@example.com")
    _git(repo_b, "config", "user.name", "PyForge")

    headers = {"Authorization": "Bearer git-tok"}
    with _make_client(tmp_path) as client:
        # Push a new commit from repo_a
        (repo_a / "hello.py").write_text("print('v2')\n", encoding="utf-8")
        _git(repo_a, "add", "hello.py")
        _git(repo_a, "commit", "-m", "v2")
        assert (
            client.post(
                "/api/workspace/open", json={"path": str(repo_a)}, headers=headers
            ).status_code
            == 200
        )
        push_res = client.post("/api/git/push", headers=headers)
        assert push_res.status_code == 200

        # Pull into repo_b
        assert (
            client.post(
                "/api/workspace/open", json={"path": str(repo_b)}, headers=headers
            ).status_code
            == 200
        )
        pull_res = client.post("/api/git/pull", headers=headers)
        assert pull_res.status_code == 200
        assert (repo_b / "hello.py").read_text(encoding="utf-8") == "print('v2')\n"


def test_git_blame_returns_author_and_summary(tmp_path: Path) -> None:
    repo = tmp_path / "blame_repo"
    repo.mkdir()
    _git(repo, "init")
    _git(repo, "config", "user.email", "pyforge@example.com")
    _git(repo, "config", "user.name", "PyForge Dev")

    target = repo / "app.py"
    target.write_text("x = 1\ny = 2\n", encoding="utf-8")
    _git(repo, "add", "app.py")
    _git(repo, "commit", "-m", "add x and y")

    # Add an uncommitted line
    target.write_text("x = 1\ny = 2\nz = 3\n", encoding="utf-8")

    headers = {"Authorization": "Bearer git-tok"}
    with _make_client(tmp_path) as client:
        assert (
            client.post(
                "/api/workspace/open", json={"path": str(repo)}, headers=headers
            ).status_code
            == 200
        )
        res = client.get("/api/git/blame?path=app.py", headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert data["path"] == "app.py"
        assert len(data["lines"]) == 3
        assert data["lines"][0]["author"] == "PyForge Dev"
        assert data["lines"][0]["summary"] == "add x and y"
        assert data["lines"][2]["short_sha"] == "working"
        assert data["lines"][2]["author"] == "Uncommitted"
