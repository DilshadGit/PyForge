"""Project-wide search and Command Forge file index endpoints."""

import re
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    FileIndexResponse,
    SearchReplaceRequest,
    SearchReplaceResponse,
    SearchRequest,
    SearchResponse,
)

router = APIRouter(prefix="/api/search", tags=["search"], dependencies=[Depends(verify_token)])


@router.post("", response_model=SearchResponse)
async def search_workspace(
    body: SearchRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> SearchResponse:
    try:
        return await state.search.search(workspace, body)
    except re.error as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid regular expression: {exc}",
        ) from exc


@router.post("/replace", response_model=SearchReplaceResponse)
async def replace_in_workspace(
    body: SearchReplaceRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> SearchReplaceResponse:
    try:
        return state.search.replace_all(workspace, body)
    except re.error as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid regular expression: {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.get("/files", response_model=FileIndexResponse)
async def list_workspace_files(
    limit: int = Query(default=2000, ge=1, le=5000),
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> FileIndexResponse:
    return state.search.list_files(workspace, limit=limit)
