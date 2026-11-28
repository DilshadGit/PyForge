"""Language Server Protocol status endpoints."""

from fastapi import APIRouter, Depends, Query

from pyforge.api.deps import AppState, get_state, verify_token
from pyforge.schemas import LspStatusResponse

router = APIRouter(prefix="/api/lsp", tags=["lsp"], dependencies=[Depends(verify_token)])


@router.get("/status", response_model=LspStatusResponse)
async def lsp_status(
    language: str = Query(default="python"),
    state: AppState = Depends(get_state),
) -> LspStatusResponse:
    return state.lsp.status(
        language=language,
        workspace_root=state.workspace_root,
        python_path=state.active_env,
    )
