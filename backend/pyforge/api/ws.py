"""WebSocket endpoints for real-time workspace events and runner output streams."""

from __future__ import annotations

import asyncio
import contextlib

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status

from pyforge.api.deps import AppState, verify_ws_token
from pyforge.services.lsp_manager import LspServerUnavailableError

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


@router.websocket("/ws/lsp/{language}")
async def ws_lsp_bridge(websocket: WebSocket, language: str) -> None:
    state: AppState = websocket.app.state.pyforge
    if not verify_ws_token(websocket, state) or state.workspace_root is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    try:
        session = await state.lsp.get_or_start(
            language=language,
            workspace_root=state.workspace_root,
            python_path=state.active_env,
        )
    except LspServerUnavailableError as exc:
        await websocket.accept()
        await websocket.send_json(
            {
                "jsonrpc": "2.0",
                "method": "pyforge/lspError",
                "params": {"language": language, "message": str(exc)},
            }
        )
        await websocket.close(code=status.WS_1011_INTERNAL_ERROR)
        return

    await websocket.accept()
    await websocket.send_json(
        {
            "jsonrpc": "2.0",
            "method": "pyforge/lspReady",
            "params": {
                "language": language,
                "rootUri": session.root_uri,
                "pythonPath": session.python_path,
                "server": "basedpyright-langserver",
            },
        }
    )

    notif_queue = session.subscribe()
    send_lock = asyncio.Lock()

    async def safe_send(payload: dict[str, object]) -> None:
        async with send_lock:
            await websocket.send_json(payload)

    async def forward_notifications() -> None:
        try:
            while True:
                notif = await notif_queue.get()
                await safe_send(notif)
        except (WebSocketDisconnect, asyncio.CancelledError, RuntimeError):
            return

    async def handle_request(client_id: object, method: str, params: object) -> None:
        try:
            resp = await session.send_request(
                method,
                params if isinstance(params, dict) else None,
            )
            out: dict[str, object] = {"jsonrpc": "2.0", "id": client_id}
            if "error" in resp:
                out["error"] = resp["error"]
            else:
                out["result"] = resp.get("result")
            await safe_send(out)
        except Exception as exc:
            with contextlib.suppress(Exception):
                await safe_send(
                    {
                        "jsonrpc": "2.0",
                        "id": client_id,
                        "error": {"code": -32603, "message": str(exc)},
                    }
                )

    notif_task = asyncio.create_task(forward_notifications())
    in_flight: set[asyncio.Task[None]] = set()
    try:
        while True:
            raw = await websocket.receive_json()
            if not isinstance(raw, dict):
                continue
            method = raw.get("method")
            if not isinstance(method, str):
                continue
            params = raw.get("params")
            if "id" in raw:
                task = asyncio.create_task(handle_request(raw["id"], method, params))
                in_flight.add(task)
                task.add_done_callback(in_flight.discard)
            else:
                await session.send_notification(
                    method,
                    params if isinstance(params, dict) else None,
                )
    except (WebSocketDisconnect, asyncio.CancelledError):
        pass
    finally:
        session.unsubscribe(notif_queue)
        notif_task.cancel()
        for task in list(in_flight):
            task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await notif_task


@router.websocket("/ws/terminal/{term_id}")
async def ws_terminal_bridge(websocket: WebSocket, term_id: str) -> None:
    state: AppState = websocket.app.state.pyforge
    if not verify_ws_token(websocket, state):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    try:
        history, queue, is_done = state.pty.subscribe(term_id)
    except KeyError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await websocket.accept()
    if history:
        await websocket.send_json({"type": "output", "data": history})
    if is_done:
        await websocket.close()
        return

    async def forward_output() -> None:
        try:
            while True:
                item = await queue.get()
                if item is None:
                    with contextlib.suppress(RuntimeError):
                        await websocket.close()
                    return
                await websocket.send_json(item)
        except (WebSocketDisconnect, asyncio.CancelledError, RuntimeError):
            return

    out_task = asyncio.create_task(forward_output())
    try:
        while True:
            msg = await websocket.receive_json()
            if not isinstance(msg, dict):
                continue
            msg_type = msg.get("type")
            if msg_type == "input":
                data = msg.get("data")
                if isinstance(data, str):
                    state.pty.write(term_id, data)
            elif msg_type == "resize":
                cols = msg.get("cols")
                rows = msg.get("rows")
                if isinstance(cols, int) and isinstance(rows, int):
                    state.pty.resize(term_id, cols, rows)
    except (WebSocketDisconnect, asyncio.CancelledError):
        pass
    finally:
        state.pty.unsubscribe(term_id, queue)
        out_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await out_task


@router.websocket("/ws/debug/{session_id}")
async def ws_debug_stream(websocket: WebSocket, session_id: str) -> None:
    state: AppState = websocket.app.state.pyforge
    if not verify_ws_token(websocket, state):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    try:
        session = state.dap.get(session_id)
        history, queue, is_done = session.subscribe()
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
        session.unsubscribe(queue)
