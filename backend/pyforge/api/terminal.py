"""Interactive PTY terminal REST endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import TerminalSessionInfo, TerminalStartRequest
from pyforge.services.fs_service import PathSecurityError

router = APIRouter(prefix="/api/terminal", tags=["terminal"], dependencies=[Depends(verify_token)])


@router.post("/start", response_model=TerminalSessionInfo)
async def start_terminal(
    body: TerminalStartRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> TerminalSessionInfo:
    try:
        return await state.pty.start(workspace, state.active_env, body)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.get("/sessions", response_model=list[TerminalSessionInfo])
async def list_terminals(state: AppState = Depends(get_state)) -> list[TerminalSessionInfo]:
    return state.pty.list_sessions()


@router.post("/close/{term_id}", response_model=TerminalSessionInfo)
async def close_terminal(
    term_id: str,
    state: AppState = Depends(get_state),
) -> TerminalSessionInfo:
    try:
        return await state.pty.close(term_id)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
