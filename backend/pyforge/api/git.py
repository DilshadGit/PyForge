"""Git Workbench REST endpoints (status, diff, stage, unstage, commit, branches, log)."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    GitAccountConnectRequest,
    GitAccountsResponse,
    GitBlameResponse,
    GitBranchInfo,
    GitCheckoutRequest,
    GitCommitEntry,
    GitCommitRequest,
    GitCommitResponse,
    GitCreateRemoteRepoRequest,
    GitCreateRemoteRepoResponse,
    GitDiffResponse,
    GitPathsRequest,
    GitProviderAccount,
    GitStageHunkRequest,
    GitStatusResponse,
    GitSyncResponse,
)
from pyforge.services.fs_service import PathSecurityError
from pyforge.services.git_accounts_service import GitAccountError
from pyforge.services.git_service import GitCommandError

router = APIRouter(prefix="/api/git", tags=["git"], dependencies=[Depends(verify_token)])


@router.get("/status", response_model=GitStatusResponse)
async def git_status(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitStatusResponse:
    try:
        return await state.git.status(workspace)
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/diff", response_model=GitDiffResponse)
async def git_diff(
    path: str = Query(..., min_length=1),
    staged: bool = Query(default=False),
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitDiffResponse:
    try:
        return await state.git.diff(workspace, path, staged=staged)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/stage", response_model=GitStatusResponse)
async def git_stage(
    body: GitPathsRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitStatusResponse:
    try:
        return await state.git.stage(workspace, body.paths)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/unstage", response_model=GitStatusResponse)
async def git_unstage(
    body: GitPathsRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitStatusResponse:
    try:
        return await state.git.unstage(workspace, body.paths)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/commit", response_model=GitCommitResponse)
async def git_commit(
    body: GitCommitRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitCommitResponse:
    try:
        return await state.git.commit(workspace, body.message)
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/branches", response_model=list[GitBranchInfo])
async def git_branches(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> list[GitBranchInfo]:
    try:
        return await state.git.branches(workspace)
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/checkout", response_model=GitStatusResponse)
async def git_checkout(
    body: GitCheckoutRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitStatusResponse:
    try:
        res = await state.git.checkout(workspace, body.branch, create=body.create)
        await state.events.publish("git.checkout", {"branch": res.branch})
        return res
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/log", response_model=list[GitCommitEntry])
async def git_log(
    limit: int = Query(default=15, ge=1, le=50),
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> list[GitCommitEntry]:
    return await state.git.log(workspace, limit=limit)


@router.post("/pull", response_model=GitSyncResponse)
async def git_pull(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitSyncResponse:
    try:
        async with state.git_accounts.askpass_env(workspace) as auth_env:
            return await state.git.pull(workspace, env_overrides=auth_env)
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/push", response_model=GitSyncResponse)
async def git_push(
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitSyncResponse:
    try:
        async with state.git_accounts.askpass_env(workspace) as auth_env:
            return await state.git.push(workspace, env_overrides=auth_env)
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/stage-hunk", response_model=GitStatusResponse)
async def git_stage_hunk(
    body: GitStageHunkRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitStatusResponse:
    try:
        return await state.git.stage_hunk(workspace, body.patch, reverse=body.reverse)
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/blame", response_model=GitBlameResponse)
async def git_blame(
    path: str = Query(..., min_length=1),
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> GitBlameResponse:
    try:
        return await state.git.blame(workspace, path)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except GitCommandError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/accounts", response_model=GitAccountsResponse)
async def git_accounts_list(state: AppState = Depends(get_state)) -> GitAccountsResponse:
    return GitAccountsResponse(accounts=state.git_accounts.list_accounts())


@router.post("/accounts/connect", response_model=GitProviderAccount)
async def git_accounts_connect(
    body: GitAccountConnectRequest,
    state: AppState = Depends(get_state),
) -> GitProviderAccount:
    try:
        return await state.git_accounts.connect_account(body.provider, body.token, body.base_url)
    except GitAccountError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/accounts/{provider}")
async def git_accounts_disconnect(
    provider: str,
    state: AppState = Depends(get_state),
) -> dict[str, bool]:
    if provider not in {"github", "gitlab"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported provider")
    return {"disconnected": state.git_accounts.disconnect_account(provider)}


@router.post("/accounts/create-repo", response_model=GitCreateRemoteRepoResponse)
async def git_accounts_create_repo(
    body: GitCreateRemoteRepoRequest,
    state: AppState = Depends(get_state),
) -> GitCreateRemoteRepoResponse:
    try:
        return await state.git_accounts.create_remote_repo(state.workspace_root, body)
    except (GitAccountError, GitCommandError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
