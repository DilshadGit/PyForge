"""Workspace-scoped file system operations with path-traversal protection."""

from __future__ import annotations

import shutil
from pathlib import Path

from pyforge.schemas import FileContentResponse, FileNode, FileTreeResponse, FileWriteResponse

DEFAULT_IGNORED_NAMES = frozenset(
    {
        ".git",
        "__pycache__",
        ".pytest_cache",
        ".ruff_cache",
        ".mypy_cache",
        "node_modules",
        ".venv",
    }
)


class PathSecurityError(ValueError):
    """Raised when a requested path escapes the active workspace root."""


class FileConflictError(RuntimeError):
    """Raised when a file was modified on disk after it was loaded."""


class FileSystemService:
    """Safe file tree, read, write, and CRUD operations within a workspace root."""

    def resolve_safe(self, workspace_root: Path, rel_path: str) -> Path:
        root = workspace_root.resolve()
        cleaned = rel_path.strip().lstrip("/") if rel_path not in ("", ".") else ""
        target = (root / cleaned).resolve()
        try:
            target.relative_to(root)
        except ValueError as exc:
            raise PathSecurityError(f"Path '{rel_path}' escapes workspace root") from exc
        return target

    def list_tree(
        self,
        workspace_root: Path,
        rel_path: str = "",
        include_hidden: bool = False,
    ) -> FileTreeResponse:
        root = workspace_root.resolve()
        target_dir = self.resolve_safe(root, rel_path)
        if not target_dir.exists() or not target_dir.is_dir():
            raise FileNotFoundError(f"Directory not found: {rel_path or '.'}")

        entries: list[FileNode] = []
        for child in target_dir.iterdir():
            name = child.name
            if not include_hidden and (name in DEFAULT_IGNORED_NAMES or name.startswith(".")):
                continue

            rel_child = child.relative_to(root).as_posix()
            is_dir = child.is_dir()
            has_children = False
            size: int | None = None

            if is_dir:
                try:
                    has_children = any(child.iterdir())
                except PermissionError:
                    has_children = False
            else:
                try:
                    size = child.stat().st_size
                except OSError:
                    size = None

            entries.append(
                FileNode(
                    name=name,
                    path=rel_child,
                    kind="directory" if is_dir else "file",
                    size=size,
                    has_children=has_children,
                )
            )

        entries.sort(key=lambda node: (node.kind != "directory", node.name.lower()))
        rel_dir = "" if target_dir == root else target_dir.relative_to(root).as_posix()
        return FileTreeResponse(root=str(root), relative_path=rel_dir, entries=entries)

    def read_file(self, workspace_root: Path, rel_path: str) -> FileContentResponse:
        target = self.resolve_safe(workspace_root, rel_path)
        if not target.exists() or not target.is_file():
            raise FileNotFoundError(f"File not found: {rel_path}")

        stat = target.stat()
        content = target.read_text(encoding="utf-8")
        normalized = target.relative_to(workspace_root.resolve()).as_posix()
        return FileContentResponse(
            path=normalized,
            content=content,
            mtime=stat.st_mtime,
            size=stat.st_size,
        )

    def write_file(
        self,
        workspace_root: Path,
        rel_path: str,
        content: str,
        expected_mtime: float | None = None,
    ) -> FileWriteResponse:
        target = self.resolve_safe(workspace_root, rel_path)
        if expected_mtime is not None and target.exists():
            current_mtime = target.stat().st_mtime
            if abs(current_mtime - expected_mtime) > 1e-3:
                raise FileConflictError(
                    f"File '{rel_path}' changed on disk since it was last read"
                )

        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        stat = target.stat()
        normalized = target.relative_to(workspace_root.resolve()).as_posix()
        return FileWriteResponse(path=normalized, mtime=stat.st_mtime, size=stat.st_size)

    def create_file(self, workspace_root: Path, rel_path: str) -> str:
        target = self.resolve_safe(workspace_root, rel_path)
        if target.exists():
            raise FileExistsError(f"Path already exists: {rel_path}")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text("", encoding="utf-8")
        return target.relative_to(workspace_root.resolve()).as_posix()

    def create_dir(self, workspace_root: Path, rel_path: str) -> str:
        target = self.resolve_safe(workspace_root, rel_path)
        if target.exists():
            raise FileExistsError(f"Path already exists: {rel_path}")
        target.mkdir(parents=True, exist_ok=False)
        return target.relative_to(workspace_root.resolve()).as_posix()

    def rename(self, workspace_root: Path, rel_path: str, new_rel_path: str) -> tuple[str, str]:
        src = self.resolve_safe(workspace_root, rel_path)
        dst = self.resolve_safe(workspace_root, new_rel_path)
        if not src.exists():
            raise FileNotFoundError(f"Path not found: {rel_path}")
        if dst.exists():
            raise FileExistsError(f"Destination already exists: {new_rel_path}")
        dst.parent.mkdir(parents=True, exist_ok=True)
        src.rename(dst)
        root = workspace_root.resolve()
        return src.relative_to(root).as_posix(), dst.relative_to(root).as_posix()

    def delete(self, workspace_root: Path, rel_path: str) -> str:
        root = workspace_root.resolve()
        target = self.resolve_safe(root, rel_path)
        if target == root:
            raise PathSecurityError("Cannot delete the workspace root directory")
        if not target.exists():
            raise FileNotFoundError(f"Path not found: {rel_path}")
        normalized = target.relative_to(root).as_posix()
        if target.is_dir():
            shutil.rmtree(target)
        else:
            target.unlink()
        return normalized
