"""Health and readiness endpoints."""

from fastapi import APIRouter, Depends

from pyforge import __version__
from pyforge.api.deps import AppState, get_state
from pyforge.schemas import HealthResponse

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health(state: AppState = Depends(get_state)) -> HealthResponse:
    return HealthResponse(
        version=__version__,
        workspace=str(state.workspace_root) if state.workspace_root else None,
    )
