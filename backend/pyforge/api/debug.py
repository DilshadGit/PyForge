"""Visual Python debugger (DAP / debugpy) REST endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    DebugActionRequest,
    DebugBreakpointsRequest,
    DebugBreakpointsResponse,
    DebugEvaluateRequest,
    DebugEvaluateResponse,
    DebugScope,
    DebugSessionInfo,
    DebugStackFrame,
    DebugStartRequest,
    DebugVariable,
)
from pyforge.services.fs_service import PathSecurityError

router = APIRouter(prefix="/api/debug", tags=["debug"], dependencies=[Depends(verify_token)])


@router.post("/start", response_model=DebugSessionInfo)
async def start_debug(
    body: DebugStartRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> DebugSessionInfo:
    try:
        return await state.dap.start(workspace, state.active_env, body)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc


@router.get("/sessions", response_model=list[DebugSessionInfo])
async def list_debug_sessions(state: AppState = Depends(get_state)) -> list[DebugSessionInfo]:
    return state.dap.list_sessions()


@router.post("/{session_id}/action", response_model=DebugSessionInfo)
async def debug_action(
    session_id: str,
    body: DebugActionRequest,
    state: AppState = Depends(get_state),
) -> DebugSessionInfo:
    try:
        session = state.dap.get(session_id)
        return await session.perform_action(body.action)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/{session_id}/breakpoints", response_model=DebugBreakpointsResponse)
async def sync_breakpoints(
    session_id: str,
    body: DebugBreakpointsRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> DebugBreakpointsResponse:
    try:
        session = state.dap.get(session_id)
        abs_path = state.fs.resolve_safe(workspace, body.path)
        specs = body.breakpoints if body.breakpoints is not None else body.lines
        verified = await session.set_breakpoints(abs_path, list(specs))
        return DebugBreakpointsResponse(path=body.path, verified_lines=verified)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.get("/{session_id}/stack", response_model=list[DebugStackFrame])
async def get_stack(
    session_id: str,
    state: AppState = Depends(get_state),
) -> list[DebugStackFrame]:
    try:
        session = state.dap.get(session_id)
        return await session.fetch_stack()
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/{session_id}/scopes", response_model=list[DebugScope])
async def get_scopes(
    session_id: str,
    frame_id: int = Query(...),
    state: AppState = Depends(get_state),
) -> list[DebugScope]:
    try:
        session = state.dap.get(session_id)
        return await session.fetch_scopes(frame_id)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/{session_id}/variables", response_model=list[DebugVariable])
async def get_variables(
    session_id: str,
    variables_reference: int = Query(..., ge=1),
    state: AppState = Depends(get_state),
) -> list[DebugVariable]:
    try:
        session = state.dap.get(session_id)
        return await session.fetch_variables(variables_reference)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{session_id}/evaluate", response_model=DebugEvaluateResponse)
async def evaluate_expression(
    session_id: str,
    body: DebugEvaluateRequest,
    state: AppState = Depends(get_state),
) -> DebugEvaluateResponse:
    try:
        session = state.dap.get(session_id)
        return await session.evaluate(body.expression, frame_id=body.frame_id)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
