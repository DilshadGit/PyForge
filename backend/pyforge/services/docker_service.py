"""Docker and Docker Compose management service."""

from __future__ import annotations

import asyncio
import json
import re
import shutil
from pathlib import Path

from pyforge.schemas import DockerActionResponse, DockerContainerInfo, DockerStatusResponse

_CONTAINER_ID_RE = re.compile(r"^[A-Za-z0-9_.-]{1,128}$")
_COMPOSE_FILES = ("compose.yaml", "compose.yml", "docker-compose.yml", "docker-compose.yaml")


def _has_compose_file(workspace_root: Path | None) -> bool:
    if workspace_root is None:
        return False
    return any((workspace_root / name).is_file() for name in _COMPOSE_FILES)


async def _run_docker(
    args: list[str], cwd: Path | None = None, timeout: float = 30.0
) -> tuple[int, str]:
    docker_bin = shutil.which("docker")
    if not docker_bin:
        return 127, "docker CLI is not installed on PATH"
    proc = await asyncio.create_subprocess_exec(
        docker_bin,
        *args,
        cwd=str(cwd) if cwd else None,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
    )
    try:
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except TimeoutError:
        proc.kill()
        await proc.wait()
        return 124, f"docker {' '.join(args)} timed out"
    return proc.returncode or 0, stdout.decode("utf-8", errors="replace").strip()


async def get_docker_status(workspace_root: Path | None) -> DockerStatusResponse:
    has_compose = _has_compose_file(workspace_root)
    if not shutil.which("docker"):
        return DockerStatusResponse(
            available=False,
            has_compose=has_compose,
            error="Docker CLI is not installed on PATH.",
        )

    rc, out = await _run_docker(["ps", "-a", "--format", "{{json .}}"], timeout=10.0)
    if rc != 0:
        return DockerStatusResponse(
            available=True,
            has_compose=has_compose,
            error=out or "Docker daemon is not running.",
        )

    containers: list[DockerContainerInfo] = []
    for line in out.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        containers.append(
            DockerContainerInfo(
                id=str(item.get("ID") or ""),
                name=str(item.get("Names") or ""),
                image=str(item.get("Image") or ""),
                status=str(item.get("Status") or ""),
                state=str(item.get("State") or ""),
                ports=str(item.get("Ports") or ""),
            )
        )
    return DockerStatusResponse(available=True, has_compose=has_compose, containers=containers)


async def run_container_action(container_id: str, action: str) -> DockerActionResponse:
    if not _CONTAINER_ID_RE.match(container_id):
        raise ValueError("Invalid container ID")
    if action not in {"start", "stop", "restart", "logs"}:
        raise ValueError(f"Unsupported container action: {action}")
    args = ["logs", "--tail", "100", container_id] if action == "logs" else [action, container_id]
    rc, out = await _run_docker(args, timeout=30.0)
    return DockerActionResponse(ok=rc == 0, output=out)


async def run_compose_action(workspace_root: Path, action: str) -> DockerActionResponse:
    if action not in {"up", "down", "ps"}:
        raise ValueError(f"Unsupported compose action: {action}")
    if not _has_compose_file(workspace_root):
        return DockerActionResponse(ok=False, output="No compose.yaml or docker-compose.yml found.")
    args = ["compose", "up", "-d"] if action == "up" else ["compose", action]
    rc, out = await _run_docker(args, cwd=workspace_root, timeout=90.0)
    return DockerActionResponse(ok=rc == 0, output=out)
