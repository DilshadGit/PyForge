"""Safe .env file parser and workspace-scoped environment loader."""

from __future__ import annotations

from pathlib import Path

from pyforge.services.fs_service import FileSystemService


def parse_dotenv(text: str) -> dict[str, str]:
    """Parse .env file contents into key/value pairs."""
    env: dict[str, str] = {}
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export ") :].lstrip()
        if "=" not in line:
            continue

        key, raw_val = line.split("=", 1)
        key = key.strip()
        if not key:
            continue

        val = raw_val.strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
            quote = val[0]
            inner = val[1:-1]
            if quote == '"':
                inner = (
                    inner.replace("\\n", "\n")
                    .replace("\\r", "\r")
                    .replace("\\t", "\t")
                    .replace('\\"', '"')
                )
            env[key] = inner
        else:
            if " #" in val:
                val = val.split(" #", 1)[0].rstrip()
            env[key] = val
    return env


def load_workspace_env(
    fs_service: FileSystemService,
    workspace_root: Path,
    env_file: str | None,
) -> dict[str, str]:
    """Load and parse a workspace-relative .env file with path-traversal protection."""
    if not env_file or not env_file.strip():
        return {}
    target = fs_service.resolve_safe(workspace_root, env_file.strip())
    if not target.exists() or not target.is_file():
        raise FileNotFoundError(f"Env file not found: {env_file}")
    return parse_dotenv(target.read_text(encoding="utf-8", errors="replace"))
