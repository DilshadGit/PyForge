"""Pydantic v2 data contracts shared across REST and WebSocket endpoints."""

from typing import Any, Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    version: str
    workspace: str | None = None


class WorkspaceOpenRequest(BaseModel):
    path: str = Field(..., min_length=1)


class WorkspaceInfo(BaseModel):
    path: str
    name: str
    active_env: str | None = None


class RecentWorkspace(BaseModel):
    path: str
    name: str
    last_opened: str


class FileNode(BaseModel):
    name: str
    path: str
    kind: Literal["file", "directory"]
    size: int | None = None
    has_children: bool = False


class FileTreeResponse(BaseModel):
    root: str
    relative_path: str
    entries: list[FileNode]


class FileContentResponse(BaseModel):
    path: str
    content: str
    mtime: float
    size: int


class FileWriteRequest(BaseModel):
    path: str = Field(..., min_length=1)
    content: str
    expected_mtime: float | None = None


class FileWriteResponse(BaseModel):
    path: str
    mtime: float
    size: int


class FileOpRequest(BaseModel):
    op: Literal["create_file", "create_dir", "rename", "delete"]
    path: str = Field(..., min_length=1)
    new_path: str | None = None


class FileOpResponse(BaseModel):
    ok: bool = True
    op: str
    path: str
    new_path: str | None = None


class PythonEnvInfo(BaseModel):
    id: str
    name: str
    executable: str
    version: str
    kind: Literal["uv", "venv", "poetry", "conda", "system"]
    is_active: bool = False


class EnvSelectRequest(BaseModel):
    executable: str = Field(..., min_length=1)


class RunStartRequest(BaseModel):
    mode: Literal["file", "module", "pytest"] = "file"
    target: str = Field(..., min_length=1)
    args: list[str] = Field(default_factory=list)
    cwd: str | None = None


class RunSessionInfo(BaseModel):
    run_id: str
    mode: str
    target: str
    command: list[str]
    status: Literal["running", "finished", "stopped", "error"]
    exit_code: int | None = None


class JsonRpcNotification(BaseModel):
    jsonrpc: Literal["2.0"] = "2.0"
    method: str
    params: dict[str, Any] = Field(default_factory=dict)
