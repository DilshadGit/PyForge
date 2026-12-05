"""Python Plugin System REST endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    PluginCommandResponse,
    PluginInfo,
    PluginInstallRequest,
    PluginLifecycleEventRequest,
    PluginLifecycleEventResponse,
    PluginRunRequest,
    PluginStatusWidgetSchema,
    PluginThemeSchema,
    PluginToggleRequest,
    PluginUninstallResponse,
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


@router.post("/install", response_model=PluginInfo)
async def install_plugin(
    body: PluginInstallRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> PluginInfo:
    try:
        return await state.plugins.install_from_archive(workspace, body.source)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to install plugin: {exc}",
        ) from exc


@router.delete("/{plugin_id}", response_model=PluginUninstallResponse)
async def uninstall_plugin(
    plugin_id: str,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> PluginUninstallResponse:
    try:
        ok = state.plugins.uninstall_workspace_plugin(workspace, plugin_id)
        return PluginUninstallResponse(uninstalled=ok, plugin_id=plugin_id)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/widgets", response_model=list[PluginStatusWidgetSchema])
async def list_plugin_widgets(
    active_file: str | None = Query(default=None),
    state: AppState = Depends(get_state),
) -> list[PluginStatusWidgetSchema]:
    return await state.plugins.collect_status_widgets(
        workspace_root=state.workspace_root,
        active_file=active_file,
        python_executable=state.active_env,
    )


@router.get("/themes", response_model=list[PluginThemeSchema])
async def list_plugin_themes(state: AppState = Depends(get_state)) -> list[PluginThemeSchema]:
    return state.plugins.list_themes()


@router.post("/events", response_model=PluginLifecycleEventResponse)
async def dispatch_plugin_event(
    body: PluginLifecycleEventRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> PluginLifecycleEventResponse:
    return await state.plugins.dispatch_lifecycle_event(
        event=body.event,
        workspace_root=workspace,
        path=body.path,
        content=body.content,
        python_executable=state.active_env,
    )
