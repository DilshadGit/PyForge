"""Workspace file tree, read/write, and CRUD endpoints."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status

from pyforge.api.deps import AppState, get_state, require_workspace, verify_token
from pyforge.schemas import (
    FileContentResponse,
    FileOpRequest,
    FileOpResponse,
    FileTreeResponse,
    FileWriteRequest,
    FileWriteResponse,
)
from pyforge.services.fs_service import FileConflictError, PathSecurityError

router = APIRouter(prefix="/api/files", tags=["files"], dependencies=[Depends(verify_token)])


@router.get("/tree", response_model=FileTreeResponse)
async def get_file_tree(
    path: str = Query(default=""),
    include_hidden: bool = Query(default=False),
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> FileTreeResponse:
    try:
        return state.fs.list_tree(workspace, rel_path=path, include_hidden=include_hidden)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/content", response_model=FileContentResponse)
async def read_file(
    path: str = Query(..., min_length=1),
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> FileContentResponse:
    try:
        return state.fs.read_file(workspace, path)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except UnicodeDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Binary or non-UTF-8 files are not supported in the text editor yet",
        ) from exc


@router.put("/content", response_model=FileWriteResponse)
async def write_file(
    body: FileWriteRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> FileWriteResponse:
    try:
        return state.fs.write_file(
            workspace,
            rel_path=body.path,
            content=body.content,
            expected_mtime=body.expected_mtime,
        )
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except FileConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.post("/ops", response_model=FileOpResponse)
async def file_operation(
    body: FileOpRequest,
    workspace: Path = Depends(require_workspace),
    state: AppState = Depends(get_state),
) -> FileOpResponse:
    try:
        if body.op == "create_file":
            created = state.fs.create_file(workspace, body.path)
            return FileOpResponse(op=body.op, path=created)
        if body.op == "create_dir":
            created = state.fs.create_dir(workspace, body.path)
            return FileOpResponse(op=body.op, path=created)
        if body.op == "rename":
            if not body.new_path:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="new_path is required for rename operations",
                )
            old_p, new_p = state.fs.rename(workspace, body.path, body.new_path)
            return FileOpResponse(op=body.op, path=old_p, new_path=new_p)
        deleted = state.fs.delete(workspace, body.path)
        return FileOpResponse(op=body.op, path=deleted)
    except PathSecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except FileExistsError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
