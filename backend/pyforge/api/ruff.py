"""Ruff live linting and formatting endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    RuffCheckRequest,
    RuffCheckResponse,
    RuffFixRequest,
    RuffFixResponse,
    RuffFormatRequest,
    RuffFormatResponse,
    RuffWorkspaceResponse,
)
from pyforge.services.fs_service import PathSecurityError

router = APIRouter(prefix="/api/ruff", tags=["ruff"], dependencies=[Depends(verify_token)])


@router.post("/check", response_model=RuffCheckResponse)
async def check_file(
    body: RuffCheckRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RuffCheckResponse:
    try:
        return await state.ruff.check(workspace, body.path, body.content)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.post("/format", response_model=RuffFormatResponse)
async def format_file(
    body: RuffFormatRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RuffFormatResponse:
    try:
        return await state.ruff.format_code(workspace, body.path, body.content)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.post("/fix", response_model=RuffFixResponse)
async def fix_file(
    body: RuffFixRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RuffFixResponse:
    try:
        return await state.ruff.fix_code(workspace, body.path, body.content)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.post("/workspace-check", response_model=RuffWorkspaceResponse)
async def check_workspace(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RuffWorkspaceResponse:
    return await state.ruff.check_workspace(workspace, fix=False)


@router.post("/workspace-fix", response_model=RuffWorkspaceResponse)
async def fix_workspace(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RuffWorkspaceResponse:
    return await state.ruff.check_workspace(workspace, fix=True)
