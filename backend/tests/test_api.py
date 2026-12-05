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

        # Ruff fix removes fixable unused import while reporting remaining errors
        fix = client.post(
            "/api/ruff/fix",
            json={"path": "pkg/calc.py", "content": "import os\n\nx = y\n"},
            headers=headers,
        )
        assert fix.status_code == 200
        fix_data = fix.json()
        assert fix_data["available"] is True
        assert fix_data["changed"] is True
        assert "import os" not in fix_data["content"]
        assert any(d["code"] == "F821" for d in fix_data["diagnostics"])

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

        # Project-wide search & replace updates matching files safely
        replace_res = client.post(
            "/api/search/replace",
            json={"query": "Calc", "replace": "Math", "case_sensitive": True},
            headers=headers,
        )
        assert replace_res.status_code == 200
        rep_data = replace_res.json()
        assert rep_data["files_changed"] == 1
        assert rep_data["total_replacements"] == 1
        assert (workspace / "README.md").read_text(encoding="utf-8") == (
            "# PyForge Demo\nHello Math\n"
        )

        # Path traversal in replace paths is rejected
        bad_replace = client.post(
            "/api/search/replace",
            json={"query": "Math", "replace": "X", "paths": ["../escape.txt"]},
            headers=headers,
        )
        assert bad_replace.status_code == 400

        # File index for Command Forge Ctrl+P
        index_res = client.get("/api/search/files", headers=headers)
        assert index_res.status_code == 200
        assert index_res.json()["files"] == ["README.md", "pkg/calc.py"]


def test_basedpyright_lsp_completion_hover_and_definition(tmp_path: Path) -> None:
    workspace = tmp_path / "lsp_proj"
    workspace.mkdir()
    helpers_py = workspace / "helpers.py"
    helpers_py.write_text(
        'def forge_power(level: int) -> str:\n'
        '    """Return the forge power badge."""\n'
        '    return f"Level {level}"\n',
        encoding="utf-8",
    )
    app_py = workspace / "app.py"
    app_content = (
        "import helpers\n\n"
        "badge = helpers.forge_power(7)\n"
        "label = helpers.\n"
    )
    app_py.write_text(app_content, encoding="utf-8")
    headers = {"Authorization": "Bearer lsp-tok"}

    with _make_client(tmp_path, token="lsp-tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        status_before = client.get("/api/lsp/status", headers=headers)
        assert status_before.status_code == 200
        assert status_before.json()["available"] is True

        def recv_response(ws: object, expected_id: int) -> dict[str, object]:
            while True:
                msg = ws.receive_json()  # type: ignore[attr-defined]
                if msg.get("id") == expected_id:
                    return msg  # type: ignore[no-any-return]

        with client.websocket_connect("/ws/lsp/python?token=lsp-tok") as ws:
            ready = ws.receive_json()
            assert ready["method"] == "pyforge/lspReady"
            root_uri = ready["params"]["rootUri"]
            app_uri = f"{root_uri}/app.py"

            ws.send_json(
                {
                    "jsonrpc": "2.0",
                    "method": "textDocument/didOpen",
                    "params": {
                        "textDocument": {
                            "uri": app_uri,
                            "languageId": "python",
                            "version": 1,
                            "text": app_content,
                        }
                    },
                }
            )

            # 1. Hover over `forge_power` on line 2 (0-indexed), col 18
            ws.send_json(
                {
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "textDocument/hover",
                    "params": {
                        "textDocument": {"uri": app_uri},
                        "position": {"line": 2, "character": 18},
                    },
                }
            )
            hover_resp = recv_response(ws, 1)
            hover_val = str(hover_resp.get("result"))
            assert "forge_power" in hover_val
            assert "level: int" in hover_val

            # 2. Go to Definition on `forge_power` -> jumps to helpers.py line 0
            ws.send_json(
                {
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "textDocument/definition",
                    "params": {
                        "textDocument": {"uri": app_uri},
                        "position": {"line": 2, "character": 18},
                    },
                }
            )
            def_resp = recv_response(ws, 2)
            def_result = def_resp.get("result")
            assert isinstance(def_result, list) and len(def_result) >= 1
            assert str(def_result[0]["uri"]).endswith("/helpers.py")
            assert def_result[0]["range"]["start"]["line"] == 0

            # 3. Autocomplete after `helpers.` on line 3, col 16
            ws.send_json(
                {
                    "jsonrpc": "2.0",
                    "id": 3,
                    "method": "textDocument/completion",
                    "params": {
                        "textDocument": {"uri": app_uri},
                        "position": {"line": 3, "character": 16},
                    },
                }
            )
            comp_resp = recv_response(ws, 3)
            comp_result = comp_resp.get("result")
            items = comp_result["items"] if isinstance(comp_result, dict) else comp_result
            labels = [item["label"] for item in items]
            assert "forge_power" in labels

        status_after = client.get("/api/lsp/status", headers=headers)
        assert status_after.status_code == 200
        assert status_after.json()["running"] is True


def test_pty_terminal_interactive_session_and_venv_inheritance(tmp_path: Path) -> None:
    workspace = tmp_path / "pty_proj"
    workspace.mkdir()
    headers = {"Authorization": "Bearer pty-tok"}

    with _make_client(tmp_path, token="pty-tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        started = client.post(
            "/api/terminal/start",
            json={"cols": 90, "rows": 24},
            headers=headers,
        )
        assert started.status_code == 200
        term = started.json()
        term_id = term["term_id"]
        assert term["status"] == "running"
        assert term["cwd"] == str(workspace.resolve())

        collected = ""
        with client.websocket_connect(f"/ws/terminal/{term_id}?token=pty-tok") as ws:
            ws.send_json({"type": "resize", "cols": 100, "rows": 30})
            ws.send_json({"type": "input", "data": "echo PYFORGE_PTY_WORKS && exit\n"})
            for _ in range(50):
                msg = ws.receive_json()
                if msg["type"] == "output":
                    collected += msg["data"]
                elif msg["type"] == "exit":
                    break

        assert "PYFORGE_PTY_WORKS" in collected

        sessions = client.get("/api/terminal/sessions", headers=headers)
        assert sessions.status_code == 200
        assert any(s["term_id"] == term_id for s in sessions.json())


def test_debugpy_breakpoint_variables_stepping_and_evaluate(tmp_path: Path) -> None:
    workspace = tmp_path / "dbg_proj"
    workspace.mkdir()
    script = workspace / "calc_debug.py"
    script.write_text(
        "def double(n: int) -> int:\n"
        "    result = n * 2\n"
        "    return result\n\n"
        "value = double(21)\n"
        'print(f"FINAL={value}")\n',
        encoding="utf-8",
    )
    headers = {"Authorization": "Bearer dbg-tok"}

    with _make_client(tmp_path, token="dbg-tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        started = client.post(
            "/api/debug/start",
            json={
                "target": "calc_debug.py",
                "breakpoints": {"calc_debug.py": [2]},
            },
            headers=headers,
        )
        assert started.status_code == 200
        session_id = started.json()["session_id"]

        def wait_for_event(ws: object, expected_type: str) -> tuple[dict[str, object], str]:
            out = ""
            for _ in range(100):
                msg = ws.receive_json()  # type: ignore[attr-defined]
                if msg.get("type") == "output":
                    out += str(msg.get("data", ""))
                if msg.get("type") == expected_type:
                    return msg, out
            raise AssertionError(f"Never received debug event '{expected_type}'")

        with client.websocket_connect(f"/ws/debug/{session_id}?token=dbg-tok") as ws:
            # 1. Hit breakpoint on line 2
            stopped, _ = wait_for_event(ws, "stopped")
            top = stopped["top_frame"]
            assert isinstance(top, dict)
            assert top["path"] == "calc_debug.py"
            assert top["line"] == 2
            frame_id = int(top["id"])

            # 2. Inspect Locals -> n == '21'
            scopes = client.get(
                f"/api/debug/{session_id}/scopes",
                params={"frame_id": frame_id},
                headers=headers,
            )
            assert scopes.status_code == 200
            locals_scope = scopes.json()[0]
            vars_res = client.get(
                f"/api/debug/{session_id}/variables",
                params={"variables_reference": locals_scope["variables_reference"]},
                headers=headers,
            )
            assert vars_res.status_code == 200
            var_map = {v["name"]: v["value"] for v in vars_res.json()}
            assert var_map["n"] == "21"

            # 3. Step Over (next) -> pauses on line 3 where result == 42
            step_res = client.post(
                f"/api/debug/{session_id}/action",
                json={"action": "next"},
                headers=headers,
            )
            assert step_res.status_code == 200
            stopped2, _ = wait_for_event(ws, "stopped")
            top2 = stopped2["top_frame"]
            assert isinstance(top2, dict)
            assert top2["line"] == 3

            # 4. Evaluate expression in paused frame
            eval_res = client.post(
                f"/api/debug/{session_id}/evaluate",
                json={"expression": "result + 8", "frame_id": int(top2["id"])},
                headers=headers,
            )
            assert eval_res.status_code == 200
            assert eval_res.json()["result"] == "50"

            # 5. Continue to completion and verify stdout
            cont_res = client.post(
                f"/api/debug/{session_id}/action",
                json={"action": "continue"},
                headers=headers,
            )
            assert cont_res.status_code == 200
            _, output = wait_for_event(ws, "terminated")
            assert "FINAL=42" in output


def test_git_workbench_status_diff_stage_commit_and_branch(tmp_path: Path) -> None:
    import subprocess

    workspace = tmp_path / "git_proj"
    workspace.mkdir()
    subprocess.run(["git", "init", "-b", "main"], cwd=workspace, check=True)
    subprocess.run(["git", "config", "user.name", "PyForge Test"], cwd=workspace, check=True)
    subprocess.run(["git", "config", "user.email", "test@pyforge.dev"], cwd=workspace, check=True)

    app_py = workspace / "app.py"
    app_py.write_text("print('v1')\n", encoding="utf-8")
    subprocess.run(["git", "add", "app.py"], cwd=workspace, check=True)
    subprocess.run(["git", "commit", "-m", "init"], cwd=workspace, check=True)

    # Modify tracked file and add untracked file
    app_py.write_text("print('v2')\n", encoding="utf-8")
    (workspace / "notes.txt").write_text("hello git\n", encoding="utf-8")
    headers = {"Authorization": "Bearer git-tok"}

    with _make_client(tmp_path, token="git-tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        status_res = client.get("/api/git/status", headers=headers)
        assert status_res.status_code == 200
        st = status_res.json()
        assert st["is_repo"] is True
        assert st["branch"] == "main"
        by_path = {c["path"]: c for c in st["changes"]}
        assert by_path["app.py"]["unstaged"] is True
        assert by_path["notes.txt"]["untracked"] is True

        # Diff on tracked modified file & untracked new file
        diff_tracked = client.get("/api/git/diff", params={"path": "app.py"}, headers=headers)
        assert diff_tracked.status_code == 200
        assert "-print('v1')" in diff_tracked.json()["diff"]
        assert "+print('v2')" in diff_tracked.json()["diff"]

        diff_untracked = client.get("/api/git/diff", params={"path": "notes.txt"}, headers=headers)
        assert diff_untracked.status_code == 200
        assert diff_untracked.json()["is_untracked"] is True
        assert "+hello git" in diff_untracked.json()["diff"]

        # Stage, verify staged diff, unstage, re-stage and commit
        staged = client.post("/api/git/stage", json={"paths": ["app.py"]}, headers=headers)
        assert staged.status_code == 200
        assert any(c["path"] == "app.py" and c["staged"] for c in staged.json()["changes"])

        staged_diff = client.get(
            "/api/git/diff",
            params={"path": "app.py", "staged": True},
            headers=headers,
        )
        assert staged_diff.status_code == 200
        assert "+print('v2')" in staged_diff.json()["diff"]

        unstaged = client.post("/api/git/unstage", json={"paths": ["app.py"]}, headers=headers)
        assert unstaged.status_code == 200
        assert any(c["path"] == "app.py" and not c["staged"] for c in unstaged.json()["changes"])

        assert client.post("/api/git/stage", json={"paths": []}, headers=headers).status_code == 200
        commit_res = client.post(
            "/api/git/commit",
            json={"message": "feat: update app to v2"},
            headers=headers,
        )
        assert commit_res.status_code == 200
        assert len(commit_res.json()["short_sha"]) == 7

        # Log and branch creation/checkout
        log_res = client.get("/api/git/log", headers=headers)
        assert log_res.status_code == 200
        assert log_res.json()[0]["subject"] == "feat: update app to v2"

        checkout_res = client.post(
            "/api/git/checkout",
            json={"branch": "feature/ui", "create": True},
            headers=headers,
        )
        assert checkout_res.status_code == 200
        assert checkout_res.json()["branch"] == "feature/ui"

        branches = client.get("/api/git/branches", headers=headers)
        assert branches.status_code == 200
        branch_names = {b["name"]: b["is_current"] for b in branches.json()}
        assert branch_names["feature/ui"] is True
        assert branch_names["main"] is False


def test_live_python_scratchpad_persistent_kernel_and_reset(tmp_path: Path) -> None:
    workspace = tmp_path / "lab_proj"
    workspace.mkdir()
    headers = {"Authorization": "Bearer lab-tok"}

    with _make_client(tmp_path, token="lab-tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        r1 = client.post(
            "/api/scratchpad/exec",
            json={"code": "x = 10\nprint('hello lab')"},
            headers=headers,
        )
        assert r1.status_code == 200
        d1 = r1.json()
        assert d1["exec_count"] == 1
        assert "hello lab" in d1["stdout"]
        assert any(v["name"] == "x" and v["repr"] == "10" for v in d1["variables"])

        # Persistent variable across cells + final expression evaluation
        r2 = client.post(
            "/api/scratchpad/exec",
            json={"code": "x * 4 + 2"},
            headers=headers,
        )
        assert r2.status_code == 200
        d2 = r2.json()
        assert d2["exec_count"] == 2
        assert d2["result"] == "42"

        # Runtime error stays isolated and kernel survives
        r3 = client.post(
            "/api/scratchpad/exec",
            json={"code": "1 / 0"},
            headers=headers,
        )
        assert r3.status_code == 200
        assert "ZeroDivisionError" in (r3.json()["error"] or "")

        reset_res = client.post("/api/scratchpad/reset", headers=headers)
        assert reset_res.status_code == 200
        assert reset_res.json()["running"] is False
        assert reset_res.json()["exec_count"] == 0


def test_python_plugin_system_discovery_lifecycle_and_execution(tmp_path: Path) -> None:
    import sqlite3

    workspace = tmp_path / "plug_proj"
    workspace.mkdir()
    (workspace / "worker.py").write_text(
        "# TODO: optimize worker queue\n"
        "def run_job(x: int) -> int:\n"
        "    return x + 1\n",
        encoding="utf-8",
    )

    # Add a workspace SQLite DB to test sqlite-inspector
    db_file = workspace / "sample.sqlite3"
    conn = sqlite3.connect(db_file)
    conn.execute("CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT)")
    conn.execute("INSERT INTO tasks (title) VALUES ('Ship PyForge')")
    conn.commit()
    conn.close()

    # Add a workspace-local plugin under .pyforge/plugins/
    local_plugin = workspace / ".pyforge" / "plugins" / "custom-hello"
    local_plugin.mkdir(parents=True)
    (local_plugin / "plugin.toml").write_text(
        '[plugin]\nid = "custom-hello"\nname = "Custom Hello"\nversion = "0.1.0"\n'
        'entry = "main.py"\n\n[[commands]]\nid = "greet"\ntitle = "Greet"\nhandler = "greet"\n',
        encoding="utf-8",
    )
    (local_plugin / "main.py").write_text(
        "def greet(ctx):\n"
        '    return {"summary": f"Hi from {ctx.workspace_root.name}", "items": []}\n',
        encoding="utf-8",
    )

    headers = {"Authorization": "Bearer plug-tok"}

    with _make_client(tmp_path, token="plug-tok") as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        listed = client.get("/api/plugins", headers=headers)
        assert listed.status_code == 200
        plugin_ids = {p["id"] for p in listed.json()}
        assert {"todo-scanner", "sqlite-inspector", "python-metrics", "custom-hello"} <= plugin_ids

        # Run built-in todo-scanner
        todo_run = client.post(
            "/api/plugins/todo-scanner/commands/scan/run",
            json={},
            headers=headers,
        )
        assert todo_run.status_code == 200
        assert any(
            item["path"] == "worker.py" and item["line"] == 1
            for item in todo_run.json()["items"]
        )

        # Run built-in sqlite-inspector
        sql_run = client.post(
            "/api/plugins/sqlite-inspector/commands/inspect/run",
            json={},
            headers=headers,
        )
        assert sql_run.status_code == 200
        assert any("tasks (1 rows)" in item["title"] for item in sql_run.json()["items"])

        # Run workspace-local plugin
        custom_run = client.post(
            "/api/plugins/custom-hello/commands/greet/run",
            json={},
            headers=headers,
        )
        assert custom_run.status_code == 200
        assert "Hi from plug_proj" in custom_run.json()["summary"]

        # Disable & verify disabled error, then re-enable
        disabled = client.post(
            "/api/plugins/todo-scanner/toggle",
            json={"enabled": False},
            headers=headers,
        )
        assert disabled.status_code == 200
        assert disabled.json()["enabled"] is False

        blocked = client.post(
            "/api/plugins/todo-scanner/commands/scan/run",
            json={},
            headers=headers,
        )
        assert blocked.status_code == 400

        reenabled = client.post(
            "/api/plugins/todo-scanner/toggle",
            json={"enabled": True},
            headers=headers,
        )
        assert reenabled.status_code == 200
        assert reenabled.json()["loaded"] is True


def test_user_settings_and_workspace_session_persistence(tmp_path: Path) -> None:
    workspace = tmp_path / "session_proj"
    workspace.mkdir()
    headers = {"Authorization": "Bearer set-tok"}

    with _make_client(tmp_path, token="set-tok") as client:
        # Defaults
        default_settings = client.get("/api/settings", headers=headers)
        assert default_settings.status_code == 200
        assert default_settings.json()["format_on_save"] is True
        assert default_settings.json()["auto_save"] is False

        # Update user settings
        updated = client.put(
            "/api/settings",
            json={
                "format_on_save": True,
                "auto_save": True,
                "auto_save_delay_ms": 800,
                "font_size": 15,
                "theme": "minimal-forge-light",
            },
            headers=headers,
        )
        assert updated.status_code == 200
        assert updated.json()["auto_save"] is True
        assert updated.json()["font_size"] == 15

        # Open workspace and save session state
        assert client.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        saved_session = client.put(
            "/api/workspace/session",
            json={
                "open_tabs": ["a.py", "b.py"],
                "active_tab": "b.py",
                "breakpoints": {"a.py": [3, 12]},
                "sidebar_view": "git",
                "drawer_open": True,
                "drawer_tab": "scratchpad",
            },
            headers=headers,
        )
        assert saved_session.status_code == 200

    # New app instance backed by the same SQLite store restores both cleanly
    with _make_client(tmp_path, token="set-tok") as client2:
        restored_settings = client2.get("/api/settings", headers=headers)
        assert restored_settings.status_code == 200
        assert restored_settings.json()["auto_save"] is True
        assert restored_settings.json()["theme"] == "minimal-forge-light"

        assert client2.post(
            "/api/workspace/open",
            json={"path": str(workspace)},
            headers=headers,
        ).status_code == 200

        restored_session = client2.get("/api/workspace/session", headers=headers)
        assert restored_session.status_code == 200
        data = restored_session.json()
        assert data["open_tabs"] == ["a.py", "b.py"]
        assert data["active_tab"] == "b.py"
        assert data["breakpoints"] == {"a.py": [3, 12]}
        assert data["sidebar_view"] == "git"
        assert data["drawer_tab"] == "scratchpad"


def test_workspace_templates_and_create(tmp_path: Path) -> None:
    headers = {"Authorization": "Bearer wiz-tok"}
    parent = tmp_path / "projects"
    parent.mkdir()

    with _make_client(tmp_path, token="wiz-tok") as client:
        tpl_res = client.get("/api/workspace/templates", headers=headers)
        assert tpl_res.status_code == 200
        tpl_ids = {t["id"] for t in tpl_res.json()}
        assert {"python", "fastapi", "flask", "django", "typer", "datascience"}.issubset(tpl_ids)

        create_res = client.post(
            "/api/workspace/create",
            json={
                "parent_dir": str(parent),
                "name": "demo_api",
                "framework": "fastapi",
                "create_venv": False,
                "upgrade_pip": False,
                "install_framework_deps": False,
                "create_readme": True,
                "create_gitignore": True,
                "init_git": True,
            },
            headers=headers,
        )
        assert create_res.status_code == 200
        body = create_res.json()
        project_dir = parent / "demo_api"
        assert body["workspace"]["name"] == "demo_api"
        assert (project_dir / "main.py").exists()
        assert (project_dir / "tests" / "test_main.py").exists()
        assert (project_dir / "README.md").exists()
        assert (project_dir / ".gitignore").exists()
        assert (project_dir / "pyproject.toml").exists()
        assert (project_dir / ".git").exists()
