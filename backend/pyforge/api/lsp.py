"""Language Server Protocol status and configuration endpoints."""

from fastapi import APIRouter, Depends, Query

from pyforge.api.deps import AppState, get_state, verify_token
from pyforge.schemas import LspServersResponse, LspServersUpdateRequest, LspStatusResponse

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


@router.get("/servers", response_model=LspServersResponse)
async def list_lsp_servers(state: AppState = Depends(get_state)) -> LspServersResponse:
    return LspServersResponse(servers=state.lsp.list_server_statuses())


@router.put("/servers", response_model=LspServersResponse)
async def update_lsp_servers(
    body: LspServersUpdateRequest,
    state: AppState = Depends(get_state),
) -> LspServersResponse:
    saved = state.store.save_lsp_servers(body.servers)
    await state.lsp.reload_configs(saved)
    return LspServersResponse(servers=state.lsp.list_server_statuses())
