"""SQLite database inspection endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import DbQueryRequest, DbQueryResponse, DbTableInfo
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
