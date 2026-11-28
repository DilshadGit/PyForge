"""End-to-end tests for PyForge FastAPI backend."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _make_client(tmp_path: Path, token: str = "test-secret") -> TestClient:
    settings = Settings(
        token=token,
        dev_mode=False,
        data_dir=tmp_path / "appdata",
    )
    app = create_app(settings)
    return TestClient(app)


def test_health_and_token_enforcement(tmp_path: Path) -> None:
    workspace = tmp_path / "sample_project"
    workspace.mkdir()

    with _make_client(tmp_path, token="secret-123") as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        assert res.json()["status"] == "ok"

        unauthorized = client.post("/api/workspace/open", json={"path": str(workspace)})
        assert unauthorized.status_code == 401

        authorized = client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers={"Authorization": "Bearer secret-123"},
        )
        assert authorized.status_code == 200
        assert authorized.json()["name"] == "sample_project"


def test_file_crud_conflict_and_path_traversal_guard(tmp_path: Path) -> None:
    workspace = tmp_path / "proj"
    workspace.mkdir()
    headers = {"Authorization": "Bearer tok"}

    with _make_client(tmp_path, token="tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        # Create folder and file
        assert client.post(
            "/api/files/ops",
            json={"op": "create_dir", "path": "src"},
            headers=headers,
        ).status_code == 200
        assert client.post(
            "/api/files/ops",
            json={"op": "create_file", "path": "src/hello.py"},
            headers=headers,
        ).status_code == 200

        # Write & read back
        written = client.put(
            "/api/files/content",
            json={"path": "src/hello.py", "content": "print('PyForge')\n"},
            headers=headers,
        )
        assert written.status_code == 200
        mtime = written.json()["mtime"]

        read = client.get("/api/files/content", params={"path": "src/hello.py"}, headers=headers)
        assert read.status_code == 200
        assert read.json()["content"] == "print('PyForge')\n"

        # Stale mtime triggers 409 conflict
        conflict = client.put(
            "/api/files/content",
            json={
                "path": "src/hello.py",
                "content": "changed\n",
                "expected_mtime": mtime - 10.0,
            },
            headers=headers,
        )
        assert conflict.status_code == 409

        # Tree listing
        tree = client.get("/api/files/tree", headers=headers)
        assert tree.status_code == 200
        assert [e["name"] for e in tree.json()["entries"]] == ["src"]

        # Path traversal must be blocked with 403
        traversal = client.get(
            "/api/files/content",
            params={"path": "../../etc/passwd"},
            headers=headers,
        )
        assert traversal.status_code == 403

        # Rename and delete
        renamed = client.post(
            "/api/files/ops",
            json={"op": "rename", "path": "src/hello.py", "new_path": "src/main.py"},
            headers=headers,
        )
        assert renamed.status_code == 200
        assert renamed.json()["new_path"] == "src/main.py"

        deleted = client.post(
            "/api/files/ops",
            json={"op": "delete", "path": "src/main.py"},
            headers=headers,
        )
        assert deleted.status_code == 200


def test_env_discovery_and_live_python_run_stream(tmp_path: Path) -> None:
    workspace = tmp_path / "runner_proj"
    workspace.mkdir()
    script = workspace / "greet.py"
    script.write_text("print('Hello from PyForge Runner!')\n", encoding="utf-8")
    headers = {"Authorization": "Bearer run-tok"}

    with _make_client(tmp_path, token="run-tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        envs = client.get("/api/envs", headers=headers)
        assert envs.status_code == 200
        env_list = envs.json()
        assert len(env_list) >= 1
        assert any(env["is_active"] for env in env_list)

        started = client.post(
            "/api/run/start",
            json={"mode": "file", "target": "greet.py"},
            headers=headers,
        )
        assert started.status_code == 200
        run_id = started.json()["run_id"]

        events = []
        with client.websocket_connect(f"/ws/run/{run_id}?token=run-tok") as ws:
            while True:
                msg = ws.receive_json()
                events.append(msg)
                if msg["type"] in ("exit", "error"):
                    break

        output_text = "".join(e["data"] for e in events if e["type"] == "output")
        assert "Hello from PyForge Runner!" in output_text
        exit_event = next(e for e in events if e["type"] == "exit")
        assert exit_event["exit_code"] == 0


def test_ruff_check_format_and_project_search(tmp_path: Path) -> None:
    workspace = tmp_path / "smart_proj"
    (workspace / "pkg").mkdir(parents=True)
    (workspace / "pkg" / "calc.py").write_text(
        "def add(a: int, b: int) -> int:\n    return a + b\n",
        encoding="utf-8",
    )
    (workspace / "README.md").write_text("# PyForge Demo\nHello Calc\n", encoding="utf-8")
    headers = {"Authorization": "Bearer m2-tok"}

    with _make_client(tmp_path, token="m2-tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        # Ruff check catches unused import (F401)
        check = client.post(
            "/api/ruff/check",
            json={"path": "pkg/calc.py", "content": "import os\n\nx = 1\n"},
            headers=headers,
        )
        assert check.status_code == 200
        check_data = check.json()
        assert check_data["available"] is True
        assert any(d["code"] == "F401" for d in check_data["diagnostics"])

        # Ruff format fixes spacing cleanly
        fmt = client.post(
            "/api/ruff/format",
            json={"path": "pkg/calc.py", "content": "x=1+2\n"},
            headers=headers,
        )
        assert fmt.status_code == 200
        assert fmt.json()["changed"] is True
        assert fmt.json()["content"] == "x = 1 + 2\n"

        # Project search finds matches across files
        search_res = client.post(
            "/api/search",
            json={"query": "def add", "case_sensitive": True, "is_regex": False},
            headers=headers,
        )
        assert search_res.status_code == 200
        matches = search_res.json()["matches"]
        assert len(matches) == 1
        assert matches[0]["path"] == "pkg/calc.py"
        assert matches[0]["line"] == 1

        # Invalid regex returns 422
        bad_regex = client.post(
            "/api/search",
            json={"query": "[unclosed", "is_regex": True},
            headers=headers,
        )
        assert bad_regex.status_code == 422

        # File index for Command Forge Ctrl+P
        index_res = client.get("/api/search/files", headers=headers)
        assert index_res.status_code == 200
        assert index_res.json()["files"] == ["README.md", "pkg/calc.py"]
