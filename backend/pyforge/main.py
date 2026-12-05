"""FastAPI application factory and CLI entrypoint for PyForge Backend."""

from __future__ import annotations

import sys
import traceback
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from pyforge import __version__
from pyforge.api import (
    ai,
    db,
    debug,
    diagnostics,
    docker_api,
    envs,
    files,
    git,
    health,
    http_client,
    lsp,
    plugins,
    ruff,
    runner,
    scratchpad,
    search,
    terminal,
    tests_runner,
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
    app.include_router(tests_runner.router)
    app.include_router(ruff.router)
    app.include_router(search.router)
    app.include_router(lsp.router)
    app.include_router(terminal.router)
    app.include_router(debug.router)
    app.include_router(git.router)
    app.include_router(scratchpad.router)
    app.include_router(plugins.router)
    app.include_router(settings_api.router)
    app.include_router(diagnostics.router)
    app.include_router(ai.router)
    app.include_router(db.router)
    app.include_router(http_client.router)
    app.include_router(docker_api.router)
    app.include_router(ws.router)

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        state: AppState | None = getattr(app.state, "pyforge", None)
        if state is not None:
            try:
                if state.store.get_user_settings().crash_reporting_enabled:
                    state.crashes.record(
                        source="backend",
                        message=str(exc) or exc.__class__.__name__,
                        stack=traceback.format_exc(),
                        context={"method": request.method, "path": request.url.path},
                    )
            except Exception:
                pass
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})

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
