"""Tests for saved run configurations and .env file loading."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app
from pyforge.services.env_loader import parse_dotenv


def _make_client(tmp_path: Path, token: str = "cfg-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_parse_dotenv_handles_quotes_comments_and_export() -> None:
    raw = (
        "# comment line\n"
        "PLAIN=hello\n"
        "export EXPORTED=world\n"
        'DOUBLE_Q="line1\\nline2"\n'
        "SINGLE_Q='keep # literal'\n"
        "INLINE=value # trailing comment\n"
    )
    parsed = parse_dotenv(raw)
    assert parsed == {
        "PLAIN": "hello",
        "EXPORTED": "world",
        "DOUBLE_Q": "line1\nline2",
        "SINGLE_Q": "keep # literal",
        "INLINE": "value",
    }


def test_run_configs_crud_and_env_injection(tmp_path: Path) -> None:
    ws = tmp_path / "proj"
    ws.mkdir()
    (ws / ".env").write_text("PYFORGE_GREETING='ForgeReady'\n", encoding="utf-8")
    (ws / "script.py").write_text(
        "import os, sys\nprint(os.environ.get('PYFORGE_GREETING'), sys.argv[1:])\n",
        encoding="utf-8",
    )

    headers = {"Authorization": "Bearer cfg-tok"}
    with _make_client(tmp_path) as client:
        assert (
            client.post(
                "/api/workspace/open",
                json={"path": str(ws)},
                headers=headers,
            ).status_code
            == 200
        )

        # Create config
        created = client.post(
            "/api/run/configs",
            json={
                "name": "Dev Script",
                "mode": "file",
                "target": "script.py",
                "args": ["--mode", "fast"],
                "env_file": ".env",
            },
            headers=headers,
        )
        assert created.status_code == 200
        cfg = created.json()
        assert cfg["name"] == "Dev Script"
        assert cfg["env_file"] == ".env"

        # List configs
        listed = client.get("/api/run/configs", headers=headers)
        assert listed.status_code == 200
        assert len(listed.json()["configs"]) == 1

        # Run with env_file and args
        started = client.post(
            "/api/run/start",
            json={
                "mode": cfg["mode"],
                "target": cfg["target"],
                "args": cfg["args"],
                "env_file": cfg["env_file"],
            },
            headers=headers,
        )
        assert started.status_code == 200
        run_id = started.json()["run_id"]

        output_text = ""
        with client.websocket_connect(f"/ws/run/{run_id}?token=cfg-tok") as ws_conn:
            while True:
                msg = ws_conn.receive_json()
                if msg.get("type") == "output":
                    output_text += msg.get("data", "")
                elif msg.get("type") in ("exit", "error"):
                    break

        assert "ForgeReady ['--mode', 'fast']" in output_text

        # Path-traversal guard on env_file
        escaped = client.post(
            "/api/run/start",
            json={"mode": "file", "target": "script.py", "env_file": "../outside.env"},
            headers=headers,
        )
        assert escaped.status_code == 403

        # Delete config
        deleted = client.delete(f"/api/run/configs/{cfg['id']}", headers=headers)
        assert deleted.status_code == 200
        assert client.get("/api/run/configs", headers=headers).json()["configs"] == []
