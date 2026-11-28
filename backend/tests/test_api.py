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
