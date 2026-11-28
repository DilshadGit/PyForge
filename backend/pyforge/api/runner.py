"""Python script and pytest execution endpoints."""

import sys
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import RunSessionInfo, RunStartRequest
from pyforge.services.fs_service import PathSecurityError

router = APIRouter(prefix="/api/run", tags=["runner"], dependencies=[Depends(verify_token)])


@router.post("/start", response_model=RunSessionInfo)
async def start_run(
    body: RunStartRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RunSessionInfo:
    python_exe = state.active_env or sys.executable
    try:
        return await state.runner.start(workspace, python_exe, body)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.post("/stop/{run_id}", response_model=RunSessionInfo)
async def stop_run(
    run_id: str,
    state: AppState = Depends(get_state),
) -> RunSessionInfo:
    try:
        return await state.runner.stop(run_id)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/sessions", response_model=list[RunSessionInfo])
async def list_sessions(state: AppState = Depends(get_state)) -> list[RunSessionInfo]:
    return state.runner.list_sessions()
