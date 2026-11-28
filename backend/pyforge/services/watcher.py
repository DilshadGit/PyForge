"""Async event hub and file-system watcher backed by watchfiles."""

from __future__ import annotations

import asyncio
import contextlib
from pathlib import Path
from typing import Any

from watchfiles import Change, DefaultFilter, awatch

from pyforge.schemas import JsonRpcNotification

_CHANGE_NAMES: dict[Change, str] = {
    Change.added: "added",
    Change.modified: "modified",
    Change.deleted: "deleted",
}


class EventHub:
    """In-memory pub/sub hub for JSON-RPC 2.0 notifications over WebSockets."""

    def __init__(self) -> None:
        self._subscribers: set[asyncio.Queue[dict[str, Any]]] = set()

    def subscribe(self) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=256)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[dict[str, Any]]) -> None:
        self._subscribers.discard(queue)

    async def publish(self, method: str, params: dict[str, Any]) -> None:
        payload = JsonRpcNotification(method=method, params=params).model_dump()
        for queue in list(self._subscribers):
            if queue.full():
                with contextlib.suppress(asyncio.QueueEmpty):
                    queue.get_nowait()
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(payload)


class WorkspaceWatcher:
    """Watches the active workspace root and emits fs.changed events."""

    def __init__(self, event_hub: EventHub) -> None:
        self._event_hub = event_hub
        self._task: asyncio.Task[None] | None = None
        self._stop_event: asyncio.Event | None = None

    async def start(self, workspace_root: Path) -> None:
        await self.stop()
        self._stop_event = asyncio.Event()
        self._task = asyncio.create_task(
            self._watch_loop(workspace_root.resolve(), self._stop_event),
            name="pyforge-workspace-watcher",
        )

    async def stop(self) -> None:
        if self._stop_event is not None:
            self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
        self._task = None
        self._stop_event = None

    async def _watch_loop(self, root: Path, stop_event: asyncio.Event) -> None:
        watch_filter = DefaultFilter(ignore_dirs=(".git", "__pycache__", "node_modules", ".venv"))
        async for changes in awatch(root, watch_filter=watch_filter, stop_event=stop_event):
            for change_kind, raw_path in changes:
                try:
                    rel = Path(raw_path).resolve().relative_to(root).as_posix()
                except ValueError:
                    continue
                await self._event_hub.publish(
                    "fs.changed",
                    {"kind": _CHANGE_NAMES.get(change_kind, "modified"), "path": rel},
                )
