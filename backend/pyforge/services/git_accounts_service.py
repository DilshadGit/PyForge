"""GitHub & GitLab account linking, remote repo creation, and GIT_ASKPASS auth."""

from __future__ import annotations

import asyncio
import json
import os
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Any

from pyforge.db.store import StateStore
from pyforge.schemas import (
    GitCreateRemoteRepoRequest,
    GitCreateRemoteRepoResponse,
    GitProviderAccount,
)
from pyforge.services.git_service import GitService


class GitAccountError(RuntimeError):
    """Raised when provider authentication or API calls fail."""


def _normalize_base_url(provider: str, base_url: str | None) -> str:
    if provider == "github":
        raw = (base_url or "https://github.com").strip().rstrip("/")
    else:
        raw = (base_url or "https://gitlab.com").strip().rstrip("/")
    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise GitAccountError("Base URL must start with http:// or https://")
    return f"{parsed.scheme}://{parsed.netloc}"


def _api_request(
    url: str,
    headers: dict[str, str],
    method: str = "GET",
    payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req_headers = {"Accept": "application/json", "User-Agent": "PyForge-IDE", **headers}
    if data is not None:
        req_headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15.0) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            parsed = json.loads(raw) if raw else {}
            return parsed if isinstance(parsed, dict) else {}
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        try:
            parsed_err = json.loads(body)
            detail = parsed_err.get("message") or parsed_err.get("error_description") or body
        except Exception:
            detail = body or exc.reason
        raise GitAccountError(f"Provider API error ({exc.code}): {detail}") from exc
    except urllib.error.URLError as exc:
        raise GitAccountError(f"Could not reach provider: {exc.reason}") from exc


class GitAccountsService:
    """Manages linked GitHub & GitLab tokens and repository operations."""

    def __init__(self, store: StateStore, git_service: GitService) -> None:
        self._store = store
        self._git = git_service

    def list_accounts(self) -> list[GitProviderAccount]:
        return [
            GitProviderAccount(**item, connected=True)
            for item in self._store.list_git_accounts()
        ]

    def disconnect_account(self, provider: str) -> bool:
        return self._store.delete_git_account(provider)

    async def connect_account(
        self,
        provider: str,
        token: str,
        base_url: str | None = None,
    ) -> GitProviderAccount:
        cleaned_token = token.strip()
        if not cleaned_token:
            raise GitAccountError("Token cannot be empty")
        norm_base = _normalize_base_url(provider, base_url)

        if provider == "github":
            api_base = (
                "https://api.github.com"
                if norm_base == "https://github.com"
                else f"{norm_base}/api/v3"
            )
            user_data = await asyncio.to_thread(
                _api_request,
                f"{api_base}/user",
                {"Authorization": f"Bearer {cleaned_token}"},
            )
            username = str(user_data.get("login") or "").strip()
            name = str(user_data.get("name") or username).strip()
            avatar_url = str(user_data.get("avatar_url") or "")
        else:
            user_data = await asyncio.to_thread(
                _api_request,
                f"{norm_base}/api/v4/user",
                {"PRIVATE-TOKEN": cleaned_token},
            )
            username = str(user_data.get("username") or "").strip()
            name = str(user_data.get("name") or username).strip()
            avatar_url = str(user_data.get("avatar_url") or "")

        if not username:
            raise GitAccountError("Token did not return a valid user account")

        self._store.upsert_git_account(
            provider=provider,
            base_url=norm_base,
            username=username,
            name=name,
            avatar_url=avatar_url,
            token=cleaned_token,
        )
        return GitProviderAccount(
            provider=provider,  # type: ignore[arg-type]
            base_url=norm_base,
            username=username,
            name=name,
            avatar_url=avatar_url,
            connected=True,
        )

    async def create_remote_repo(
        self,
        workspace_root: Path | None,
        req: GitCreateRemoteRepoRequest,
    ) -> GitCreateRemoteRepoResponse:
        account = self._store.get_git_account(req.provider)
        if not account:
            raise GitAccountError(f"No {req.provider} account connected")

        repo_name = req.name.strip()
        if not repo_name:
            raise GitAccountError("Repository name cannot be empty")

        if req.provider == "github":
            api_base = (
                "https://api.github.com"
                if account["base_url"] == "https://github.com"
                else f"{account['base_url']}/api/v3"
            )
            created = await asyncio.to_thread(
                _api_request,
                f"{api_base}/user/repos",
                {"Authorization": f"Bearer {account['token']}"},
                "POST",
                {
                    "name": repo_name,
                    "private": req.private,
                    "description": req.description.strip(),
                },
            )
            html_url = str(created.get("html_url") or "")
            clone_url = str(created.get("clone_url") or "")
        else:
            created = await asyncio.to_thread(
                _api_request,
                f"{account['base_url']}/api/v4/projects",
                {"PRIVATE-TOKEN": account["token"]},
                "POST",
                {
                    "name": repo_name,
                    "visibility": "private" if req.private else "public",
                    "description": req.description.strip(),
                },
            )
            html_url = str(created.get("web_url") or "")
            clone_url = str(created.get("http_url_to_repo") or "")

        if not clone_url:
            raise GitAccountError("Provider did not return a repository clone URL")

        remote_configured = False
        if (
            req.set_origin
            and workspace_root is not None
            and await self._git.is_repo(workspace_root)
        ):
            code, _, _ = await self._git._run(
                workspace_root, "remote", "get-url", "origin", check=False
            )
            if code == 0:
                await self._git._run(workspace_root, "remote", "set-url", "origin", clone_url)
            else:
                await self._git._run(workspace_root, "remote", "add", "origin", clone_url)
            remote_configured = True

        return GitCreateRemoteRepoResponse(
            provider=req.provider,
            html_url=html_url,
            clone_url=clone_url,
            remote_configured=remote_configured,
        )

    @asynccontextmanager
    async def askpass_env(self, workspace_root: Path) -> AsyncIterator[dict[str, str] | None]:
        """Provides GIT_ASKPASS env vars if origin matches a linked GitHub/GitLab host."""
        code, remote_url, _ = await self._git._run(
            workspace_root, "remote", "get-url", "origin", check=False
        )
        if code != 0 or not remote_url.strip().startswith(("http://", "https://")):
            yield None
            return

        remote_host = urllib.parse.urlparse(remote_url.strip()).netloc.lower()
        matched: dict[str, str] | None = None
        for provider in ("github", "gitlab"):
            acc = self._store.get_git_account(provider)
            if not acc:
                continue
            acc_host = urllib.parse.urlparse(acc["base_url"]).netloc.lower()
            if acc_host and acc_host == remote_host:
                matched = acc
                break

        if not matched:
            yield None
            return

        username = "x-access-token" if matched["provider"] == "github" else "oauth2"
        token = matched["token"]
        fd, script_path = tempfile.mkstemp(prefix="pyforge-askpass-", suffix=".py")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(
                    "#!/usr/bin/env python3\n"
                    "import os, sys\n"
                    "prompt = (sys.argv[1] if len(sys.argv) > 1 else '').lower()\n"
                    "if 'username' in prompt:\n"
                    "    print(os.environ.get('PYFORGE_GIT_USER', ''))\n"
                    "else:\n"
                    "    print(os.environ.get('PYFORGE_GIT_TOKEN', ''))\n"
                )
            os.chmod(script_path, 0o700)
            yield {
                "GIT_ASKPASS": script_path,
                "GIT_TERMINAL_PROMPT": "0",
                "PYFORGE_GIT_USER": username,
                "PYFORGE_GIT_TOKEN": token,
            }
        finally:
            with suppress(OSError):
                os.unlink(script_path)
