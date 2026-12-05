"""Docker and Docker Compose management endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import DockerActionResponse, DockerStatusResponse
from pyforge.services.docker_service import (
    get_docker_status,
    run_compose_action,
    run_container_action,
)

router = APIRouter(prefix="/api/docker", tags=["docker"], dependencies=[Depends(verify_token)])


@router.get("/status", response_model=DockerStatusResponse)
async def docker_status(state: AppState = Depends(get_state)) -> DockerStatusResponse:
    return await get_docker_status(state.workspace_root)


@router.post("/container/{container_id}/{action}", response_model=DockerActionResponse)
async def docker_container_action(container_id: str, action: str) -> DockerActionResponse:
    try:
        return await run_container_action(container_id, action)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/compose/{action}", response_model=DockerActionResponse)
async def docker_compose_action(
    action: str,
    workspace: Path = Depends(require_workspace),
) -> DockerActionResponse:
    try:
        return await run_compose_action(workspace, action)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
