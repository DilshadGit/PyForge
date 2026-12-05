"""Workspace lifecycle endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, verify_token
from pyforge.schemas import (
    ProjectTemplateInfo,
    RecentWorkspace,
    WorkspaceCreateRequest,
    WorkspaceCreateResponse,
    WorkspaceInfo,
    WorkspaceOpenRequest,
)
from pyforge.services.project_scaffold_service import ProjectScaffoldError

router = APIRouter(
    prefix="/api/workspace",
    tags=["workspace"],
    dependencies=[Depends(verify_token)],
)


async def _activate_workspace(state: AppState, target: Path) -> WorkspaceInfo:
    state.workspace_root = target
    state.store.record_workspace(target)
    await state.lsp.reset_workspace()
    await state.scratchpad.reset()
    state.plugins.reload(target)

    saved_env = state.store.get_active_env(target)
    discovered = await state.envs.discover(target, active_executable=saved_env)
    active = next((env.executable for env in discovered if env.is_active), None)
    state.active_env = active

    await state.watcher.start(target)
    await state.events.publish(
        "workspace.opened",
        {"path": str(target), "name": target.name, "active_env": active},
    )
    return WorkspaceInfo(path=str(target), name=target.name, active_env=active)


@router.get("/templates", response_model=list[ProjectTemplateInfo])
async def list_project_templates(
    state: AppState = Depends(get_state),
) -> list[ProjectTemplateInfo]:
    return state.scaffold.list_templates()


@router.post("/create", response_model=WorkspaceCreateResponse)
async def create_workspace(
    body: WorkspaceCreateRequest,
    state: AppState = Depends(get_state),
) -> WorkspaceCreateResponse:
    try:
        target, created_files, steps, warnings = await state.scaffold.create_project(body)
    except ProjectScaffoldError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    workspace_info = await _activate_workspace(state, target)
    return WorkspaceCreateResponse(
        workspace=workspace_info,
        created_files=created_files,
        steps=steps,
        warnings=warnings,
    )


@router.post("/open", response_model=WorkspaceInfo)
async def open_workspace(
    body: WorkspaceOpenRequest,
    state: AppState = Depends(get_state),
) -> WorkspaceInfo:
    target = Path(body.path).expanduser().resolve()
    if not target.exists() or not target.is_dir():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Workspace directory not found: {body.path}",
        )
    return await _activate_workspace(state, target)


@router.get("/current", response_model=WorkspaceInfo | None)
async def current_workspace(state: AppState = Depends(get_state)) -> WorkspaceInfo | None:
    if state.workspace_root is None:
        return None
    return WorkspaceInfo(
        path=str(state.workspace_root),
        name=state.workspace_root.name,
        active_env=state.active_env,
    )


@router.get("/recent", response_model=list[RecentWorkspace])
async def recent_workspaces(state: AppState = Depends(get_state)) -> list[RecentWorkspace]:
    return state.store.list_recent_workspaces()
