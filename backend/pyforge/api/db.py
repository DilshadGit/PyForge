"""SQLite & PostgreSQL database inspection endpoints."""

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    DbConnectionCreateRequest,
    DbConnectionInfo,
    DbPostgresQueryRequest,
    DbPostgresTablesRequest,
    DbPostgresTestRequest,
    DbPostgresTestResponse,
    DbQueryRequest,
    DbQueryResponse,
    DbTableInfo,
)
from pyforge.services.db_service import build_pg_connection_info, normalize_pg_dsn
from pyforge.services.fs_service import PathSecurityError

router = APIRouter(prefix="/api/db", tags=["database"], dependencies=[Depends(verify_token)])


@router.get("/files", response_model=list[str])
async def list_db_files(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> list[str]:
    return await state.db.list_files(workspace)


@router.get("/tables", response_model=list[DbTableInfo])
async def list_db_tables(
    path: str = Query(..., min_length=1),
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> list[DbTableInfo]:
    try:
        return await state.db.list_tables(workspace, path)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/query", response_model=DbQueryResponse)
async def query_db(
    body: DbQueryRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> DbQueryResponse:
    try:
        return await state.db.query(workspace, body.path, body.sql)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


async def _resolve_pg_dsn(
    workspace: Path,
    state: AppState,
    connection_id: str | None,
    raw_dsn: str | None,
    ssl_mode: str,
) -> tuple[str, str]:
    if raw_dsn and raw_dsn.strip():
        return raw_dsn.strip(), ssl_mode
    if connection_id:
        saved = state.store.get_db_connection(workspace, connection_id)
        if saved:
            return saved["dsn"], saved["ssl_mode"]
        discovered = await state.db.discover_postgres(workspace)
        for info, dsn in discovered:
            if info.id == connection_id:
                return dsn, ssl_mode
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Provide a PostgreSQL connection_id or dsn.",
    )


@router.get("/connections", response_model=list[DbConnectionInfo])
async def list_db_connections(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> list[DbConnectionInfo]:
    saved = [
        build_pg_connection_info(
            row["id"], row["name"], row["dsn"], ssl_mode=row["ssl_mode"], source="saved"
        )
        for row in state.store.list_db_connections(workspace)
    ]
    discovered = [info for info, _dsn in await state.db.discover_postgres(workspace)]
    return saved + discovered


@router.post("/connections", response_model=DbConnectionInfo)
async def save_db_connection(
    body: DbConnectionCreateRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> DbConnectionInfo:
    norm = normalize_pg_dsn(body.dsn)
    if not norm.startswith("postgresql://"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="DSN must start with postgresql:// or postgres://",
        )
    conn_id = f"pg-{uuid.uuid4().hex[:12]}"
    state.store.upsert_db_connection(workspace, conn_id, body.name.strip(), norm, body.ssl_mode)
    return build_pg_connection_info(
        conn_id, body.name.strip(), norm, ssl_mode=body.ssl_mode, source="saved"
    )


@router.delete("/connections/{conn_id}")
async def delete_db_connection(
    conn_id: str,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> dict[str, bool]:
    deleted = state.store.delete_db_connection(workspace, conn_id)
    return {"deleted": deleted}


@router.post("/postgres/test", response_model=DbPostgresTestResponse)
async def test_postgres_connection(
    body: DbPostgresTestRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> DbPostgresTestResponse:
    dsn, ssl_mode = await _resolve_pg_dsn(
        workspace, state, body.connection_id, body.dsn, body.ssl_mode
    )
    return await state.db.test_postgres(dsn, ssl_mode)


@router.post("/postgres/tables", response_model=list[DbTableInfo])
async def list_postgres_tables(
    body: DbPostgresTablesRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> list[DbTableInfo]:
    dsn, ssl_mode = await _resolve_pg_dsn(
        workspace, state, body.connection_id, body.dsn, body.ssl_mode
    )
    try:
        return await state.db.list_postgres_tables(dsn, ssl_mode)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/postgres/query", response_model=DbQueryResponse)
async def query_postgres(
    body: DbPostgresQueryRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> DbQueryResponse:
    dsn, ssl_mode = await _resolve_pg_dsn(
        workspace, state, body.connection_id, body.dsn, body.ssl_mode
    )
    return await state.db.query_postgres(
        dsn, body.sql, ssl_mode=ssl_mode, allow_write=body.allow_write
    )
