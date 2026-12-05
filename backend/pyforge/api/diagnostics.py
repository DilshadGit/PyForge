"""Crash reporting and update check API endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from pyforge.api.deps import AppState, get_state, verify_token
from pyforge.schemas import (
    CrashReportCreate,
    CrashReportRecordResponse,
    CrashReportsResponse,
    UpdateCheckResponse,
)

router = APIRouter(tags=["diagnostics"], dependencies=[Depends(verify_token)])


@router.get("/api/diagnostics/crashes", response_model=CrashReportsResponse)
def list_crash_reports(state: AppState = Depends(get_state)) -> CrashReportsResponse:
    settings = state.store.get_user_settings()
    return CrashReportsResponse(
        enabled=settings.crash_reporting_enabled,
        log_path=str(state.crashes.log_path),
        reports=state.crashes.list_reports(),
    )


@router.post("/api/diagnostics/crashes", response_model=CrashReportRecordResponse)
def record_crash_report(
    body: CrashReportCreate,
    state: AppState = Depends(get_state),
) -> CrashReportRecordResponse:
    settings = state.store.get_user_settings()
    if not settings.crash_reporting_enabled:
        return CrashReportRecordResponse(recorded=False, entry=None)
    entry = state.crashes.record(
        source=body.source,
        message=body.message,
        stack=body.stack,
        context=body.context,
    )
    return CrashReportRecordResponse(recorded=True, entry=entry)


@router.delete("/api/diagnostics/crashes", response_model=CrashReportsResponse)
def clear_crash_reports(state: AppState = Depends(get_state)) -> CrashReportsResponse:
    state.crashes.clear()
    settings = state.store.get_user_settings()
    return CrashReportsResponse(
        enabled=settings.crash_reporting_enabled,
        log_path=str(state.crashes.log_path),
        reports=[],
    )


@router.get("/api/updates/check", response_model=UpdateCheckResponse)
async def check_for_updates(
    force: bool = Query(default=False),
    state: AppState = Depends(get_state),
) -> UpdateCheckResponse:
    return await state.updates.check(force=force)
