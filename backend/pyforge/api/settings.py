"""User settings and per-workspace session restore endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import UserSettings, WorkspaceSessionState

router = APIRouter(prefix="/api", tags=["settings"], dependencies=[Depends(verify_token)])


@router.get("/settings", response_model=UserSettings)
async def get_settings(state: AppState = Depends(get_state)) -> UserSettings:
    return state.store.get_user_settings()


@router.put("/settings", response_model=UserSettings)
async def update_settings(
    body: UserSettings,
    state: AppState = Depends(get_state),
) -> UserSettings:
    return state.store.save_user_settings(body)


@router.get("/workspace/session", response_model=WorkspaceSessionState)
async def get_workspace_session(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> WorkspaceSessionState:
    return state.store.get_workspace_session(workspace)


@router.put("/workspace/session", response_model=WorkspaceSessionState)
async def save_workspace_session(
    body: WorkspaceSessionState,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> WorkspaceSessionState:
    return state.store.save_workspace_session(workspace, body)
