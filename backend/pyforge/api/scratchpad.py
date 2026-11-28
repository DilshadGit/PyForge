"""Live Python Scratchpad & `# %%` cell execution endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    ScratchpadExecRequest,
    ScratchpadExecResponse,
    ScratchpadStatusResponse,
)

router = APIRouter(
    prefix="/api/scratchpad",
    tags=["scratchpad"],
    dependencies=[Depends(verify_token)],
)


@router.get("/status", response_model=ScratchpadStatusResponse)
async def scratchpad_status(state: AppState = Depends(get_state)) -> ScratchpadStatusResponse:
    return state.scratchpad.status(active_python=state.active_env)


@router.post("/exec", response_model=ScratchpadExecResponse)
async def scratchpad_exec(
    body: ScratchpadExecRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> ScratchpadExecResponse:
    try:
        return await state.scratchpad.execute(workspace, state.active_env, body.code)
    except TimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_408_REQUEST_TIMEOUT,
            detail="Scratchpad cell execution timed out (20s limit)",
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc


@router.post("/reset", response_model=ScratchpadStatusResponse)
async def scratchpad_reset(state: AppState = Depends(get_state)) -> ScratchpadStatusResponse:
    return await state.scratchpad.reset()
