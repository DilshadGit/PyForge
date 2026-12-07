"""Async Git CLI service for status, diff, staging, commits, branches, and log."""

from __future__ import annotations

import asyncio
import os
from pathlib import Path

from pyforge.schemas import (
    GitBlameLine,
    GitBlameResponse,
    GitBranchInfo,
    GitCommitEntry,
    GitCommitResponse,
    GitDiffResponse,
    GitFileChange,
    GitStatusResponse,
    GitSyncResponse,
)
from pyforge.services.fs_service import FileSystemService


class GitCommandError(RuntimeError):
    """Raised when a git command exits with a non-zero status."""


class GitService:
    """Executes git CLI commands asynchronously within the active workspace."""

    def __init__(self, fs_service: FileSystemService) -> None:
        self._fs_service = fs_service

    async def _run(
        self,
        workspace_root: Path,
        *args: str,
        check: bool = True,
        env_overrides: dict[str, str] | None = None,
    ) -> tuple[int, str, str]:
        env = {**os.environ, **env_overrides} if env_overrides else None
        proc = await asyncio.create_subprocess_exec(
            "git",
            *args,
            cwd=str(workspace_root.resolve()),
            env=env,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout_b, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=15.0)
        stdout = stdout_b.decode("utf-8", errors="replace")
        stderr = stderr_b.decode("utf-8", errors="replace")
        code = proc.returncode or 0
        if check and code != 0:
            msg = stderr.strip() or stdout.strip() or f"git {' '.join(args)} failed"
            raise GitCommandError(msg)
        return code, stdout, stderr

    async def _run_with_stdin(
        self,
        workspace_root: Path,
        stdin_text: str,
        *args: str,
    ) -> tuple[int, str, str]:
        proc = await asyncio.create_subprocess_exec(
            "git",
            *args,
            cwd=str(workspace_root.resolve()),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout_b, stderr_b = await asyncio.wait_for(
            proc.communicate(stdin_text.encode("utf-8")),
            timeout=15.0,
        )
        stdout = stdout_b.decode("utf-8", errors="replace")
        stderr = stderr_b.decode("utf-8", errors="replace")
        code = proc.returncode or 0
        if code != 0:
            msg = stderr.strip() or stdout.strip() or f"git {' '.join(args)} failed"
            raise GitCommandError(msg)
        return code, stdout, stderr

    async def is_repo(self, workspace_root: Path) -> bool:
        code, stdout, _ = await self._run(
            workspace_root,
            "rev-parse",
            "--is-inside-work-tree",
            check=False,
        )
        return code == 0 and stdout.strip() == "true"

    async def status(self, workspace_root: Path) -> GitStatusResponse:
        if not await self.is_repo(workspace_root):
            return GitStatusResponse(is_repo=False)

        _, stdout, _ = await self._run(
            workspace_root,
            "status",
            "--porcelain=v2",
            "--branch",
            "-uall",
        )
        branch: str | None = None
        ahead = 0
        behind = 0
        changes: list[GitFileChange] = []

        for line in stdout.splitlines():
            if line.startswith("# branch.head "):
                head = line[len("# branch.head ") :].strip()
                branch = None if head == "(detached)" else head
            elif line.startswith("# branch.ab "):
                parts = line[len("# branch.ab ") :].split()
                for part in parts:
                    if part.startswith("+"):
                        ahead = int(part[1:])
                    elif part.startswith("-"):
                        behind = int(part[1:])
            elif line.startswith("1 ") or line.startswith("2 "):
                # Porcelain v2 tracked entry: "1 XY sub mH mI mW hH hI path"
                # Rename/copy entry ("2 "): has an extra score token + "path\torigPath"
                if line.startswith("1 "):
                    tokens = line.split(" ", 8)
                    xy = tokens[1]
                    rel_path = tokens[8]
                else:
                    tokens = line.split(" ", 9)
                    xy = tokens[1]
                    rel_path = tokens[9].split("\t", 1)[0]
                idx = xy[0]
                wt = xy[1]
                changes.append(
                    GitFileChange(
                        path=rel_path,
                        index_status=idx,
                        worktree_status=wt,
                        staged=idx != ".",
                        unstaged=wt != ".",
                        untracked=False,
                    )
                )
            elif line.startswith("? "):
                rel_path = line[2:]
                changes.append(
                    GitFileChange(
                        path=rel_path,
                        index_status="?",
                        worktree_status="?",
                        staged=False,
                        unstaged=True,
                        untracked=True,
                    )
                )

        changes.sort(key=lambda c: c.path.lower())
        return GitStatusResponse(
            is_repo=True,
            branch=branch,
            ahead=ahead,
            behind=behind,
            changes=changes,
        )

    async def diff(
        self,
        workspace_root: Path,
        rel_path: str,
        staged: bool = False,
    ) -> GitDiffResponse:
        target = self._fs_service.resolve_safe(workspace_root, rel_path)
        normalized = target.relative_to(workspace_root.resolve()).as_posix()

        args = ["diff", "--no-color"]
        if staged:
            args.append("--cached")
        args.extend(["--", normalized])

        _, stdout, _ = await self._run(workspace_root, *args)
        if stdout.strip():
            return GitDiffResponse(path=normalized, staged=staged, diff=stdout, is_untracked=False)

        # If untracked file has no git diff output, synthesize a clean unified '+' diff preview
        if not staged and target.exists() and target.is_file():
            code, ls_out, _ = await self._run(
                workspace_root,
                "ls-files",
                "--error-unmatch",
                "--",
                normalized,
                check=False,
            )
            if code != 0 and not ls_out.strip():
                try:
                    content = target.read_text(encoding="utf-8")
                    lines = content.splitlines()
                    header = (
                        f"diff --git a/{normalized} b/{normalized}\n"
                        f"new file\n"
                        f"--- /dev/null\n"
                        f"+++ b/{normalized}\n"
                        f"@@ -0,0 +1,{len(lines)} @@\n"
                    )
                    body = "\n".join(f"+{line}" for line in lines)
                    return GitDiffResponse(
                        path=normalized,
                        staged=False,
                        diff=header + body + ("\n" if body else ""),
                        is_untracked=True,
                    )
                except UnicodeDecodeError:
                    return GitDiffResponse(
                        path=normalized,
                        staged=False,
                        diff="(Binary untracked file)",
                        is_untracked=True,
                    )

        return GitDiffResponse(path=normalized, staged=staged, diff="", is_untracked=False)

    async def stage(self, workspace_root: Path, paths: list[str]) -> GitStatusResponse:
        if not paths:
            await self._run(workspace_root, "add", "-A")
        else:
            safe_paths = [
                self._fs_service.resolve_safe(workspace_root, p)
                .relative_to(workspace_root.resolve())
                .as_posix()
                for p in paths
            ]
            await self._run(workspace_root, "add", "--", *safe_paths)
        return await self.status(workspace_root)

    async def unstage(self, workspace_root: Path, paths: list[str]) -> GitStatusResponse:
        safe_paths = [
            self._fs_service.resolve_safe(workspace_root, p)
            .relative_to(workspace_root.resolve())
            .as_posix()
            for p in paths
        ]
        args = (
            ["restore", "--staged", "--", *safe_paths]
            if safe_paths
            else ["restore", "--staged", "."]
        )
        code, _, _ = await self._run(workspace_root, *args, check=False)
        if code != 0:
            # Fallback for repositories without an initial commit yet
            fallback = (
                ["rm", "--cached", "--", *safe_paths]
                if safe_paths
                else ["rm", "--cached", "-r", "."]
            )
            await self._run(workspace_root, *fallback)
        return await self.status(workspace_root)

    async def commit(self, workspace_root: Path, message: str) -> GitCommitResponse:
        cleaned = message.strip()
        if not cleaned:
            raise GitCommandError("Commit message cannot be empty")
        await self._run(workspace_root, "commit", "-m", cleaned)
        _, sha_out, _ = await self._run(workspace_root, "rev-parse", "HEAD")
        sha = sha_out.strip()
        return GitCommitResponse(sha=sha, short_sha=sha[:7], message=cleaned)

    async def branches(self, workspace_root: Path) -> list[GitBranchInfo]:
        if not await self.is_repo(workspace_root):
            return []
        _, stdout, _ = await self._run(
            workspace_root,
            "branch",
            "--format=%(HEAD)|%(refname:short)",
        )
        results: list[GitBranchInfo] = []
        for line in stdout.splitlines():
            if "|" not in line:
                continue
            head_flag, name = line.split("|", 1)
            results.append(GitBranchInfo(name=name.strip(), is_current=head_flag.strip() == "*"))
        return results

    async def checkout(
        self,
        workspace_root: Path,
        branch: str,
        create: bool = False,
    ) -> GitStatusResponse:
        cleaned = branch.strip()
        if not cleaned or cleaned.startswith("-"):
            raise GitCommandError(f"Invalid branch name: {branch}")
        args = ["checkout", "-b", cleaned] if create else ["checkout", cleaned]
        await self._run(workspace_root, *args)
        return await self.status(workspace_root)

    async def log(self, workspace_root: Path, limit: int = 15) -> list[GitCommitEntry]:
        if not await self.is_repo(workspace_root):
            return []
        code, stdout, _ = await self._run(
            workspace_root,
            "log",
            f"-n{limit}",
            "--format=%H%x1f%h%x1f%s%x1f%an%x1f%ar",
            check=False,
        )
        if code != 0:
            return []
        entries: list[GitCommitEntry] = []
        for line in stdout.splitlines():
            parts = line.split("\x1f")
            if len(parts) != 5:
                continue
            entries.append(
                GitCommitEntry(
                    sha=parts[0],
                    short_sha=parts[1],
                    subject=parts[2],
                    author=parts[3],
                    relative_date=parts[4],
                )
            )
        return entries

    async def pull(
        self,
        workspace_root: Path,
        env_overrides: dict[str, str] | None = None,
    ) -> GitSyncResponse:
        _, stdout, stderr = await self._run(
            workspace_root, "pull", env_overrides=env_overrides
        )
        output = (stdout.strip() or stderr.strip() or "Already up to date.").strip()
        return GitSyncResponse(output=output, status=await self.status(workspace_root))

    async def push(
        self,
        workspace_root: Path,
        env_overrides: dict[str, str] | None = None,
    ) -> GitSyncResponse:
        _, stdout, stderr = await self._run(
            workspace_root, "push", env_overrides=env_overrides
        )
        output = (stderr.strip() or stdout.strip() or "Pushed to remote.").strip()
        return GitSyncResponse(output=output, status=await self.status(workspace_root))

    async def stage_hunk(
        self,
        workspace_root: Path,
        patch: str,
        reverse: bool = False,
    ) -> GitStatusResponse:
        args = ["apply", "--cached", "--whitespace=nowarn"]
        if reverse:
            args.append("--reverse")
        args.append("-")
        normalized_patch = patch if patch.endswith("\n") else f"{patch}\n"
        await self._run_with_stdin(workspace_root, normalized_patch, *args)
        return await self.status(workspace_root)

    async def blame(self, workspace_root: Path, rel_path: str) -> GitBlameResponse:
        target = self._fs_service.resolve_safe(workspace_root, rel_path)
        normalized = target.relative_to(workspace_root.resolve()).as_posix()
        if not await self.is_repo(workspace_root) or not target.is_file():
            return GitBlameResponse(path=normalized, lines=[])

        code, stdout, _ = await self._run(
            workspace_root,
            "blame",
            "--line-porcelain",
            "--",
            normalized,
            check=False,
        )
        if code != 0 or not stdout:
            return GitBlameResponse(path=normalized, lines=[])

        lines: list[GitBlameLine] = []
        current_sha = ""
        current_line = 0
        author = "Unknown"
        author_time = 0
        summary = ""

        for raw in stdout.splitlines():
            if raw.startswith("\t"):
                if current_sha and current_line > 0:
                    is_uncommitted = current_sha.startswith("00000000")
                    lines.append(
                        GitBlameLine(
                            line=current_line,
                            sha=current_sha,
                            short_sha="working" if is_uncommitted else current_sha[:7],
                            author="Uncommitted" if is_uncommitted else author,
                            author_time=author_time,
                            summary="Not committed yet" if is_uncommitted else summary,
                        )
                    )
                current_sha = ""
                current_line = 0
                author = "Unknown"
                author_time = 0
                summary = ""
                continue

            parts = raw.split(" ")
            if len(parts) >= 3 and len(parts[0]) == 40 and parts[2].isdigit():
                current_sha = parts[0]
                current_line = int(parts[2])
            elif raw.startswith("author "):
                author = raw[len("author ") :].strip()
            elif raw.startswith("author-time "):
                try:
                    author_time = int(raw[len("author-time ") :].strip())
                except ValueError:
                    author_time = 0
            elif raw.startswith("summary "):
                summary = raw[len("summary ") :].strip()

        return GitBlameResponse(path=normalized, lines=lines)
