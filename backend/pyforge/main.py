"""FastAPI application factory and CLI entrypoint for PyForge Backend."""

from __future__ import annotations

import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from pyforge import __version__
from pyforge.api import (
    debug,
    envs,
    files,
    git,
    health,
    lsp,
    plugins,
    ruff,
    runner,
    scratchpad,
    search,
    terminal,
    workspace,
    ws,
)
from pyforge.api import settings as settings_api
from pyforge.api.deps import AppState
from pyforge.config import Settings


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        state = AppState(cfg)
        app.state.pyforge = state
        try:
            yield
        finally:
            await state.shutdown()

    app = FastAPI(
        title="PyForge Core Engine",
        version=__version__,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(workspace.router)
    app.include_router(files.router)
    app.include_router(envs.router)
    app.include_router(runner.router)
    app.include_router(ruff.router)
    app.include_router(search.router)
    app.include_router(lsp.router)
    app.include_router(terminal.router)
    app.include_router(debug.router)
    app.include_router(git.router)
    app.include_router(scratchpad.router)
    app.include_router(plugins.router)
    app.include_router(settings_api.router)
    app.include_router(ws.router)

    return app


app = create_app()


def run_cli() -> None:
    cfg = Settings()
    is_frozen = getattr(sys, "frozen", False)
    target: Any = app if (is_frozen or not cfg.dev_mode) else "pyforge.main:app"
    uvicorn.run(
        target,
        host=cfg.host,
        port=cfg.port,
        reload=cfg.dev_mode and not is_frozen,
        timeout_graceful_shutdown=3,
        log_level="info",
    )


if __name__ == "__main__":
    run_cli()
