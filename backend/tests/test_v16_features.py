"""Tests for v1.6.0 SQLite Database Viewer, HTTP API Tester, and Pytest Coverage."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _make_client(tmp_path: Path, token: str = "v16-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_db_viewer_and_coverage(tmp_path: Path) -> None:
    ws = tmp_path / "app_ws"
    ws.mkdir()
    db_path = ws / "app.sqlite3"
    conn = sqlite3.connect(db_path)
    conn.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)")
    conn.execute("INSERT INTO users (name) VALUES ('Alice'), ('Bob')")
    conn.commit()
    conn.close()

    (ws / "calc.py").write_text(
        "def add(a: int, b: int) -> int:\n"
        "    return a + b\n\n"
        "def unused() -> int:\n"
        "    return 99\n",
        encoding="utf-8",
    )
    (ws / "test_calc.py").write_text(
        "from calc import add\n\ndef test_add() -> None:\n    assert add(2, 3) == 5\n",
        encoding="utf-8",
    )

    headers = {"Authorization": "Bearer v16-tok"}
    with _make_client(tmp_path) as client:
        assert client.post(
            "/api/workspace/open",
            json={"path": str(ws)},
            headers=headers,
        ).status_code == 200

        files = client.get("/api/db/files", headers=headers)
        assert files.status_code == 200
        assert "app.sqlite3" in files.json()

        tables = client.get("/api/db/tables", params={"path": "app.sqlite3"}, headers=headers)
        assert tables.status_code == 200
        assert tables.json()[0]["name"] == "users"
        assert tables.json()[0]["row_count"] == 2

        q = client.post(
            "/api/db/query",
            json={"path": "app.sqlite3", "sql": "SELECT name FROM users ORDER BY id"},
            headers=headers,
        )
        assert q.status_code == 200
        assert q.json()["ok"] is True
        assert q.json()["rows"] == [["Alice"], ["Bob"]]

        # Reject mutating SQL
        bad_q = client.post(
            "/api/db/query",
            json={"path": "app.sqlite3", "sql": "DROP TABLE users"},
            headers=headers,
        )
        assert bad_q.status_code == 200
        assert bad_q.json()["ok"] is False

        # Pytest coverage
        cov = client.post("/api/tests/coverage", headers=headers)
        assert cov.status_code == 200
        cov_data = cov.json()
        assert cov_data["ok"] is True
        assert cov_data["overall_percent"] > 0
        assert any(f["path"] == "calc.py" and 5 in f["missing_lines"] for f in cov_data["files"])


def test_http_tester_validates_scheme(tmp_path: Path) -> None:
    headers = {"Authorization": "Bearer v16-tok"}
    with _make_client(tmp_path) as client:
        res = client.post(
            "/api/http/request",
            json={"method": "GET", "url": "ftp://example.com", "headers": {}, "body": ""},
            headers=headers,
        )
        assert res.status_code == 200
        assert res.json()["ok"] is False
        assert "http://" in (res.json()["error"] or "")
