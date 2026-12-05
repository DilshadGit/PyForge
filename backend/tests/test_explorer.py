"""Tests for structured pytest discovery and execution."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app


def _make_client(tmp_path: Path, token: str = "test-tok") -> TestClient:
    cfg = Settings(data_dir=tmp_path / "app", token=token)
    return TestClient(create_app(cfg))


def test_discover_and_run_structured_pytest(tmp_path: Path) -> None:
    ws = tmp_path / "proj"
    tests_dir = ws / "tests"
    tests_dir.mkdir(parents=True)
    (tests_dir / "test_sample.py").write_text(
        "import pytest\n\n"
        "def test_ok():\n"
        "    assert 1 + 1 == 2\n\n"
        "def test_fail():\n"
        "    x = 41\n"
        "    assert x == 42\n\n"
        "@pytest.mark.skip(reason='later')\n"
        "def test_skip():\n"
        "    assert True\n",
        encoding="utf-8",
    )

    headers = {"Authorization": "Bearer test-tok"}
    with _make_client(tmp_path) as client:
        assert (
            client.post(
                "/api/workspace/open",
                json={"path": str(ws)},
                headers=headers,
            ).status_code
            == 200
        )

        disc = client.get("/api/tests/discover", headers=headers)
        assert disc.status_code == 200
        disc_data = disc.json()
        assert disc_data["available"] is True
        node_ids = [t["node_id"] for t in disc_data["tests"]]
        assert "tests/test_sample.py::test_ok" in node_ids
        assert "tests/test_sample.py::test_fail" in node_ids
        assert "tests/test_sample.py::test_skip" in node_ids

        # Run all tests
        run_all = client.post("/api/tests/run", json={"node_ids": []}, headers=headers)
        assert run_all.status_code == 200
        body = run_all.json()
        assert body["available"] is True
        assert body["passed"] == 1
        assert body["failed"] == 1
        assert body["skipped"] == 1
        assert body["exit_code"] == 1

        failed_case = next(r for r in body["results"] if r["name"] == "test_fail")
        assert failed_case["outcome"] == "failed"
        assert failed_case["traceback_file"] == "tests/test_sample.py"
        assert failed_case["traceback_line"] == 8

        # Run single passing test
        run_one = client.post(
            "/api/tests/run",
            json={"node_ids": ["tests/test_sample.py::test_ok"]},
            headers=headers,
        )
        assert run_one.status_code == 200
        one_body = run_one.json()
        assert one_body["passed"] == 1
        assert one_body["failed"] == 0
        assert one_body["exit_code"] == 0
