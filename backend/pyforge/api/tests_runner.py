"""Structured pytest discovery and test-runner API endpoints."""

from __future__ import annotations

import sys
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    PytestCoverageResponse,
    PytestDiscoverResponse,
    PytestRunRequest,
    PytestRunResponse,
)
from pyforge.services.fs_service import PathSecurityError

router = APIRouter(prefix="/api/tests", tags=["tests"], dependencies=[Depends(verify_token)])


@router.get("/discover", response_model=PytestDiscoverResponse)
async def discover_tests(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> PytestDiscoverResponse:
    python_exe = state.active_env or sys.executable
    return await state.test_explorer.discover(workspace, python_exe)


@router.post("/run", response_model=PytestRunResponse)
async def run_tests(
    body: PytestRunRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> PytestRunResponse:
    python_exe = state.active_env or sys.executable
    try:
        return await state.test_explorer.run_tests(workspace, python_exe, body.node_ids)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.post("/coverage", response_model=PytestCoverageResponse)
async def run_tests_coverage(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> PytestCoverageResponse:
    python_exe = state.active_env or sys.executable
    return await state.test_explorer.run_coverage(workspace, python_exe)
