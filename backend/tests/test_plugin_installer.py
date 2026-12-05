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


def test_plugin_lifecycle_hooks_and_custom_themes(tmp_path: Path) -> None:
    ws = tmp_path / "proj_hooks"
    plugin_dir = ws / ".pyforge" / "plugins" / "theme-hooks"
    plugin_dir.mkdir(parents=True)
    (plugin_dir / "plugin.toml").write_text(
        '[plugin]\nid = "theme-hooks"\nname = "Theme & Hooks"\nversion = "1.0.0"\n',
        encoding="utf-8",
    )
    (plugin_dir / "main.py").write_text(
        "from pyforge.plugin_sdk import PluginTheme\n\n"
        "def get_themes():\n"
        "    return [PluginTheme(id='tokyo-forge', name='Tokyo Forge', appearance='dark')]\n\n"
        "def on_file_open(ctx):\n"
        "    return f'opened {ctx.active_file}'\n\n"
        "def on_file_save(ctx):\n"
        "    return f'saved {ctx.active_file}'\n",
        encoding="utf-8",
    )

    headers = {"Authorization": "Bearer plug-tok"}
    with _make_client(tmp_path) as client:
        assert (
            client.post("/api/workspace/open", json={"path": str(ws)}, headers=headers).status_code
            == 200
        )

        themes_res = client.get("/api/plugins/themes", headers=headers)
        assert themes_res.status_code == 200
        themes = themes_res.json()
        assert any(t["id"] == "tokyo-forge" and t["name"] == "Tokyo Forge" for t in themes)

        open_ev = client.post(
            "/api/plugins/events",
            json={"event": "file_open", "path": "app.py"},
            headers=headers,
        )
        assert open_ev.status_code == 200
        assert open_ev.json()["triggered"] >= 1
        assert "opened app.py" in open_ev.json()["messages"]

        save_ev = client.post(
            "/api/plugins/events",
            json={"event": "file_save", "path": "app.py", "content": "x = 1\n"},
            headers=headers,
        )
        assert save_ev.status_code == 200
        assert "saved app.py" in save_ev.json()["messages"]
