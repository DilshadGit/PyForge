"""Tests for v1.9.0 PostgreSQL connection discovery, DSN masking, and read-only guards."""

from pathlib import Path

from fastapi.testclient import TestClient

from pyforge.config import Settings
from pyforge.main import create_app
from pyforge.services.db_service import build_pg_connection_info, normalize_pg_dsn


def _client_and_headers(tmp_path: Path) -> tuple[TestClient, dict[str, str], Path]:
    workspace = tmp_path / "ws"
    workspace.mkdir()
    settings = Settings(
        token="test-token",
        data_dir=tmp_path / "data",
        default_workspace=workspace,
    )
    app = create_app(settings)
    client = TestClient(app)
    headers = {"Authorization": "Bearer test-token"}
    return client, headers, workspace


def test_dsn_normalization_and_masking() -> None:
    assert normalize_pg_dsn("postgres://u:p@db:5432/app") == "postgresql://u:p@db:5432/app"
    assert (
        normalize_pg_dsn("postgresql+psycopg://u:secret@db:5432/app")
        == "postgresql://u:secret@db:5432/app"
    )
    info = build_pg_connection_info("id1", "Dev", "postgresql://alice:s3cr3t@localhost:5432/mydb")
    assert info.dsn_masked == "postgresql://alice:****@localhost:5432/mydb"
    assert info.username == "alice"
    assert info.database == "mydb"


def test_discover_save_and_delete_postgres_connections(tmp_path: Path) -> None:
    client, headers, workspace = _client_and_headers(tmp_path)
    (workspace / ".env").write_text(
        'DATABASE_URL="postgresql://appuser:supersecret@127.0.0.1:5432/appdb"\n',
        encoding="utf-8",
    )
    (workspace / "docker-compose.yml").write_text(
        "services:\n"
        "  db:\n"
        "    image: postgres:16\n"
        "    environment:\n"
        "      POSTGRES_USER: pgadmin\n"
        "      POSTGRES_PASSWORD: pw\n"
        "      POSTGRES_DB: shop\n"
        "    ports:\n"
        "      - '5433:5432'\n",
        encoding="utf-8",
    )

    with client:
        assert (
            client.post(
                "/api/workspace/open",
                json={"path": str(workspace)},
                headers=headers,
            ).status_code
            == 200
        )
        res = client.get("/api/db/connections", headers=headers)
        assert res.status_code == 200
        conns = res.json()
        assert len(conns) == 2
        env_conn = next(c for c in conns if c["source"] == "env")
        assert "supersecret" not in env_conn["dsn_masked"]
        assert "****" in env_conn["dsn_masked"]
        compose_conn = next(c for c in conns if c["source"] == "compose")
        assert compose_conn["port"] == 5433
        assert compose_conn["database"] == "shop"

        save_res = client.post(
            "/api/db/connections",
            headers=headers,
            json={"name": "Prod Read", "dsn": "postgresql://ro:pass123@10.0.0.5:5432/prod"},
        )
        assert save_res.status_code == 200
        saved = save_res.json()
        assert saved["source"] == "saved"
        assert "pass123" not in saved["dsn_masked"]

        del_res = client.delete(f"/api/db/connections/{saved['id']}", headers=headers)
        assert del_res.status_code == 200
        assert del_res.json()["deleted"] is True


def test_postgres_query_blocks_writes_by_default(tmp_path: Path) -> None:
    client, headers, workspace = _client_and_headers(tmp_path)
    with client:
        assert (
            client.post(
                "/api/workspace/open",
                json={"path": str(workspace)},
                headers=headers,
            ).status_code
            == 200
        )
        res = client.post(
            "/api/db/postgres/query",
            headers=headers,
            json={
                "dsn": "postgresql://postgres:postgres@127.0.0.1:5432/postgres",
                "sql": "DELETE FROM users;",
                "allow_write": False,
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["ok"] is False
        assert "Read-only mode" in (body["error"] or "")
