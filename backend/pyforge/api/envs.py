"""Python environment discovery and selection endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, verify_token
from pyforge.schemas import EnvSelectRequest, PythonEnvInfo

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
