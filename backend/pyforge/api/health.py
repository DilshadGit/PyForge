"""Health and readiness endpoints."""

import asyncio
import importlib.util
import shutil
import subprocess

from fastapi import APIRouter, Depends

from pyforge import __version__
from pyforge.api.deps import AppState, get_state, verify_token
from pyforge.schemas import HealthResponse, ToolHealthItem

router = APIRouter(prefix="/api", tags=["health"])

_TOOL_SPECS: list[tuple[str, list[str], str]] = [
    ("git", ["git", "--version"], "Install git via your OS package manager."),
    ("uv", ["uv", "--version"], "Install uv: curl -LsSf https://astral.sh/uv/install.sh | sh"),
    ("ruff", ["ruff", "--version"], "Install ruff: uv tool install ruff"),
    (
        "basedpyright",
        ["basedpyright", "--version"],
        "Install basedpyright: pip install basedpyright",
    ),
    ("pytest", ["pytest", "--version"], "Install pytest in your .venv"),
    ("rg", ["rg", "--version"], "Install ripgrep (rg) for fast workspace search."),
    ("docker", ["docker", "--version"], "Install Docker Engine / Docker Desktop."),
    ("psql", ["psql", "--version"], "Install postgresql-client (or psycopg[binary] in .venv)."),
    ("ollama", ["ollama", "--version"], "Install Ollama for local AI traceback explanations."),
]


def _probe_tools_sync() -> list[ToolHealthItem]:
    items: list[ToolHealthItem] = []
    for name, cmd, hint in _TOOL_SPECS:
        exe = shutil.which(cmd[0])
        if not exe:
            items.append(ToolHealthItem(name=name, available=False, hint=hint))
            continue
        ver: str | None = None
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=3)
            out = (proc.stdout or proc.stderr or "").strip().splitlines()
            if out:
                ver = out[0][:80]
        except Exception:
            ver = "installed"
        items.append(ToolHealthItem(name=name, available=True, version=ver, hint=hint))

    has_debugpy = importlib.util.find_spec("debugpy") is not None
    items.append(
        ToolHealthItem(
            name="debugpy",
            available=has_debugpy,
            version="installed" if has_debugpy else None,
            hint="Install debugpy in your Python environment.",
        )
    )
    return items


@router.get("/health", response_model=HealthResponse)
async def health(state: AppState = Depends(get_state)) -> HealthResponse:
    return HealthResponse(
        version=__version__,
        workspace=str(state.workspace_root) if state.workspace_root else None,
    )


@router.get(
    "/health/tools", response_model=list[ToolHealthItem], dependencies=[Depends(verify_token)]
)
async def health_tools() -> list[ToolHealthItem]:
    return await asyncio.to_thread(_probe_tools_sync)
