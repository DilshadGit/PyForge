"""Tests for workspace plugin zip/URL installer, uninstaller, and status-bar widgets."""

from __future__ import annotations

import zipfile
from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _make_client(tmp_path: Path, token: str = "plug-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_install_widget_and_uninstall_workspace_plugin(tmp_path: Path) -> None:
    ws = tmp_path / "proj"
    ws.mkdir()

    # Build a valid plugin zip archive with a top-level folder
    zip_path = tmp_path / "hello-widget.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr(
            "hello-widget/plugin.toml",
            '[plugin]\n'
            'id = "hello-widget"\n'
            'name = "Hello Widget"\n'
            'version = "1.0.0"\n'
            'entry = "main.py"\n\n'
            '[[commands]]\n'
            'id = "ping"\n'
            'title = "Ping"\n'
            'handler = "run_ping"\n',
        )
        zf.writestr(
            "hello-widget/main.py",
            "from pyforge.plugin_sdk import PluginCommandResult, PluginStatusWidget\n\n"
            "def run_ping(ctx):\n"
            "    return PluginCommandResult(summary='pong')\n\n"
            "def get_status_widget(ctx):\n"
            "    return PluginStatusWidget(label='Widget: OK', tooltip='Healthy')\n",
        )

    headers = {"Authorization": "Bearer plug-tok"}
    with _make_client(tmp_path) as client:
        assert (
            client.post("/api/workspace/open", json={"path": str(ws)}, headers=headers).status_code
            == 200
        )

        # Install from local zip
        inst = client.post(
            "/api/plugins/install",
            json={"source": str(zip_path)},
            headers=headers,
        )
        assert inst.status_code == 200
        info = inst.json()
        assert info["id"] == "hello-widget"
        assert info["source"] == "workspace"
        assert info["loaded"] is True

        # Status-bar widget hook
        widgets = client.get("/api/plugins/widgets", headers=headers)
        assert widgets.status_code == 200
        assert any(
            w["plugin_id"] == "hello-widget" and w["label"] == "Widget: OK"
            for w in widgets.json()
        )

        # Cannot uninstall built-in plugins
        builtin_del = client.delete("/api/plugins/todo-scanner", headers=headers)
        assert builtin_del.status_code == 400

        # Uninstall workspace plugin
        ws_del = client.delete("/api/plugins/hello-widget", headers=headers)
        assert ws_del.status_code == 200
        assert ws_del.json()["uninstalled"] is True


def test_install_rejects_zip_slip_archive(tmp_path: Path) -> None:
    ws = tmp_path / "proj"
    ws.mkdir()
    bad_zip = tmp_path / "evil.zip"
    with zipfile.ZipFile(bad_zip, "w") as zf:
        zf.writestr("plugin.toml", '[plugin]\nid = "evil"\n')
        zf.writestr("../escape.py", "print('pwn')\n")

    headers = {"Authorization": "Bearer plug-tok"}
    with _make_client(tmp_path) as client:
        assert (
            client.post("/api/workspace/open", json={"path": str(ws)}, headers=headers).status_code
            == 200
        )
        res = client.post("/api/plugins/install", json={"source": str(bad_zip)}, headers=headers)
        assert res.status_code == 400
