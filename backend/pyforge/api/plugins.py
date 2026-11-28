"""Python Plugin System REST endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    PluginCommandResponse,
    PluginInfo,
    PluginRunRequest,
    PluginToggleRequest,
)

router = APIRouter(prefix="/api/plugins", tags=["plugins"], dependencies=[Depends(verify_token)])


@router.get("", response_model=list[PluginInfo])
async def list_plugins(state: AppState = Depends(get_state)) -> list[PluginInfo]:
    return state.plugins.list_plugins()


@router.post("/reload", response_model=list[PluginInfo])
async def reload_plugins(state: AppState = Depends(get_state)) -> list[PluginInfo]:
    return state.plugins.reload(state.workspace_root)


@router.post("/{plugin_id}/toggle", response_model=PluginInfo)
async def toggle_plugin(
    plugin_id: str,
    body: PluginToggleRequest,
    state: AppState = Depends(get_state),
) -> PluginInfo:
    try:
        return state.plugins.toggle_plugin(plugin_id, body.enabled)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{plugin_id}/commands/{command_id}/run", response_model=PluginCommandResponse)
async def run_plugin_command(
    plugin_id: str,
    command_id: str,
    body: PluginRunRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> PluginCommandResponse:
    try:
        return await state.plugins.run_command(
            plugin_id=plugin_id,
            command_id=command_id,
            workspace_root=workspace,
            active_file=body.active_file,
            active_content=body.active_content,
            python_executable=state.active_env,
        )
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except TimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_408_REQUEST_TIMEOUT,
            detail=f"Plugin '{plugin_id}' timed out",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Plugin error: {exc}",
        ) from exc
