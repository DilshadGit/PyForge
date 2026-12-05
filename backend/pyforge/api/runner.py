"""Python script and pytest execution endpoints + saved run configurations."""

import sys
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    RunConfig,
    RunConfigsResponse,
    RunConfigUpsertRequest,
    RunSessionInfo,
    RunStartRequest,
)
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
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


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


@router.get("/configs", response_model=RunConfigsResponse)
def list_run_configs(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RunConfigsResponse:
    return RunConfigsResponse(configs=state.store.list_run_configs(workspace))


@router.post("/configs", response_model=RunConfig)
@router.put("/configs", response_model=RunConfig)
def upsert_run_config(
    body: RunConfigUpsertRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RunConfig:
    config = RunConfig(
        id=body.id or uuid.uuid4().hex[:10],
        name=body.name.strip(),
        mode=body.mode,
        target=body.target.strip(),
        args=body.args,
        cwd=body.cwd.strip() if body.cwd and body.cwd.strip() else None,
        env_file=body.env_file.strip() if body.env_file and body.env_file.strip() else None,
    )
    return state.store.save_run_config(workspace, config)


@router.delete("/configs/{config_id}")
def delete_run_config(
    config_id: str,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> dict[str, bool]:
    deleted = state.store.delete_run_config(workspace, config_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Run configuration not found: {config_id}",
        )
    return {"deleted": True}
