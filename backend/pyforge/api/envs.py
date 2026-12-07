"""Python environment discovery and selection endpoints."""

import sys
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    CatalogPackageInfo,
    EnvPackageInstallRequest,
    EnvPackageInstallResponse,
    EnvPackagesResponse,
    EnvSelectRequest,
    PythonEnvInfo,
    RequirementsExportResponse,
    StackPresetInfo,
    StackPresetInstallRequest,
)

router = APIRouter(prefix="/api/envs", tags=["environments"], dependencies=[Depends(verify_token)])


@router.get("", response_model=list[PythonEnvInfo])
async def list_envs(state: AppState = Depends(get_state)) -> list[PythonEnvInfo]:
    return await state.envs.discover(
        workspace_root=state.workspace_root,
        active_executable=state.active_env,
    )


@router.post("/select", response_model=PythonEnvInfo)
async def select_env(
    body: EnvSelectRequest,
    state: AppState = Depends(get_state),
) -> PythonEnvInfo:
    exe = Path(body.executable)
    if not exe.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Python interpreter not found: {body.executable}",
        )

    state.active_env = str(exe)
    if state.workspace_root is not None:
        state.store.set_active_env(state.workspace_root, state.active_env)

    envs = await state.envs.discover(state.workspace_root, active_executable=state.active_env)
    selected = next((env for env in envs if env.executable == state.active_env), None)
    if selected is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Executable is not a valid Python interpreter: {body.executable}",
        )
    await state.lsp.notify_python_env_changed(state.active_env)
    await state.scratchpad.reset()
    await state.events.publish("env.selected", selected.model_dump())
    return selected


@router.get("/packages", response_model=EnvPackagesResponse)
async def list_env_packages(state: AppState = Depends(get_state)) -> EnvPackagesResponse:
    exe = state.active_env or sys.executable
    try:
        return await state.envs.list_packages(exe)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/install", response_model=EnvPackageInstallResponse)
async def install_env_package(
    body: EnvPackageInstallRequest,
    state: AppState = Depends(get_state),
) -> EnvPackageInstallResponse:
    exe = state.active_env or sys.executable
    try:
        return await state.envs.install_package(exe, body.package)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/catalog", response_model=list[CatalogPackageInfo])
async def list_env_catalog(state: AppState = Depends(get_state)) -> list[CatalogPackageInfo]:
    exe = state.active_env or sys.executable
    try:
        return await state.envs.list_catalog(exe)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/presets", response_model=list[StackPresetInfo])
async def list_env_presets(state: AppState = Depends(get_state)) -> list[StackPresetInfo]:
    return state.envs.list_stack_presets()


@router.post("/presets/install", response_model=EnvPackageInstallResponse)
async def install_env_preset(
    body: StackPresetInstallRequest,
    state: AppState = Depends(get_state),
) -> EnvPackageInstallResponse:
    exe = state.active_env or sys.executable
    try:
        return await state.envs.install_stack_preset(exe, body.preset_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/upgrade", response_model=EnvPackageInstallResponse)
async def upgrade_env_package(
    body: EnvPackageInstallRequest,
    state: AppState = Depends(get_state),
) -> EnvPackageInstallResponse:
    exe = state.active_env or sys.executable
    try:
        return await state.envs.upgrade_package(exe, body.package)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/uninstall", response_model=EnvPackageInstallResponse)
async def uninstall_env_package(
    body: EnvPackageInstallRequest,
    state: AppState = Depends(get_state),
) -> EnvPackageInstallResponse:
    exe = state.active_env or sys.executable
    try:
        return await state.envs.uninstall_package(exe, body.package)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/export-requirements", response_model=RequirementsExportResponse)
async def export_env_requirements(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> RequirementsExportResponse:
    exe = state.active_env or sys.executable
    try:
        return await state.envs.export_requirements(exe, workspace)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
