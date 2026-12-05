"""Built-in HTTP API tester service for local FastAPI/Flask/Django endpoints."""

from __future__ import annotations

import asyncio
import time
import urllib.error
import urllib.request

from pyforge.schemas import HttpTestRequest, HttpTestResponse


def _execute_http_sync(req: HttpTestRequest) -> HttpTestResponse:
    url = req.url.strip()
    if not (url.startswith("http://") or url.startswith("https://")):
        return HttpTestResponse(ok=False, error="URL must start with http:// or https://")

    data: bytes | None = None
    if req.body and req.method not in {"GET", "HEAD"}:
        data = req.body.encode("utf-8")

    headers = {str(k): str(v) for k, v in req.headers.items() if str(k).strip()}
    if data is not None and not any(k.lower() == "content-type" for k in headers):
        headers["Content-Type"] = "application/json"

    request = urllib.request.Request(url, data=data, headers=headers, method=req.method)
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(request, timeout=req.timeout_s) as resp:
            raw = resp.read(512_000).decode("utf-8", errors="replace")
            elapsed = round((time.perf_counter() - started) * 1000, 1)
            return HttpTestResponse(
                ok=True,
                status_code=resp.status,
                elapsed_ms=elapsed,
                headers={k: v for k, v in resp.headers.items()},
                body=raw,
            )
    except urllib.error.HTTPError as exc:
        raw = exc.read(512_000).decode("utf-8", errors="replace") if exc.fp else ""
        elapsed = round((time.perf_counter() - started) * 1000, 1)
        return HttpTestResponse(
            ok=True,
            status_code=exc.code,
            elapsed_ms=elapsed,
            headers={k: v for k, v in (exc.headers.items() if exc.headers else [])},
            body=raw,
        )
    except Exception as exc:
        elapsed = round((time.perf_counter() - started) * 1000, 1)
        return HttpTestResponse(ok=False, elapsed_ms=elapsed, error=str(exc))


async def send_http_request(req: HttpTestRequest) -> HttpTestResponse:
    return await asyncio.to_thread(_execute_http_sync, req)
