"""WebSocket endpoints for real-time workspace events and runner output streams."""

from __future__ import annotations

import asyncio
import contextlib

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status

from pyforge.api.deps import AppState, verify_ws_token

router = APIRouter(tags=["websockets"])


@router.websocket("/ws/events")
async def ws_events(websocket: WebSocket) -> None:
    state: AppState = websocket.app.state.pyforge
    if not verify_ws_token(websocket, state):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await websocket.accept()
    queue = state.events.subscribe()
    try:
        while True:
            event = await queue.get()
            await websocket.send_json(event)
    except WebSocketDisconnect:
        pass
    finally:
        state.events.unsubscribe(queue)


@router.websocket("/ws/run/{run_id}")
async def ws_run_stream(websocket: WebSocket, run_id: str) -> None:
    state: AppState = websocket.app.state.pyforge
    if not verify_ws_token(websocket, state):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    try:
        history, queue, is_done = state.runner.subscribe(run_id)
    except KeyError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await websocket.accept()
    try:
        for item in history:
            await websocket.send_json(item)
        if is_done:
            await websocket.close()
            return

        while True:
            item = await queue.get()
            if item is None:
                with contextlib.suppress(RuntimeError):
                    await websocket.close()
                return
            await websocket.send_json(item)
    except (WebSocketDisconnect, asyncio.CancelledError):
        pass
    finally:
        state.runner.unsubscribe(run_id, queue)
