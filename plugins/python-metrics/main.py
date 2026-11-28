"""Official PyForge reference plugin: Python AST code metrics & outline."""

from __future__ import annotations

import ast
import os
from pathlib import Path

from pyforge.plugin_sdk import PluginCommandResult, PluginContext, PluginItem

_IGNORED = frozenset({".git", ".venv", "venv", "node_modules", "__pycache__", "dist", ".pyforge"})


def analyze_workspace(ctx: PluginContext) -> PluginCommandResult:
    root = ctx.workspace_root
    py_files = 0
    total_lines = 0
    total_classes = 0
    total_funcs = 0
    largest: list[tuple[int, str, int, int]] = []

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in _IGNORED and not d.startswith("."))
        for fname in sorted(filenames):
            if not fname.endswith(".py"):
                continue
            full = Path(dirpath) / fname
            try:
                text = full.read_text(encoding="utf-8")
                tree = ast.parse(text, filename=str(full))
            except (OSError, UnicodeDecodeError, SyntaxError):
                continue
            py_files += 1
            loc = len(text.splitlines())
            classes = sum(isinstance(n, ast.ClassDef) for n in ast.walk(tree))
            funcs = sum(
                isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) for n in ast.walk(tree)
            )
            total_lines += loc
            total_classes += classes
            total_funcs += funcs
            rel = full.relative_to(root).as_posix()
            largest.append((loc, rel, classes, funcs))

    largest.sort(reverse=True)
    items = [
        PluginItem(
            title=f"{rel} ({loc} lines)",
            subtitle=f"{classes} classes · {funcs} functions",
            path=rel,
            line=1,
        )
        for loc, rel, classes, funcs in largest[:15]
    ]
    return PluginCommandResult(
        summary=(
            f"{py_files} Python files · {total_lines} lines · "
            f"{total_classes} classes · {total_funcs} functions"
        ),
        items=items,
    )


def outline_active_file(ctx: PluginContext) -> PluginCommandResult:
    if not ctx.active_file or ctx.active_content is None:
        return PluginCommandResult(summary="Open a Python file to inspect its AST outline.")
    if not ctx.active_file.endswith((".py", ".pyi")):
        return PluginCommandResult(summary=f"'{ctx.active_file}' is not a Python file.")

    tree = ast.parse(ctx.active_content, filename=ctx.active_file)
    items: list[PluginItem] = []
    for node in tree.body:
        if isinstance(node, ast.ClassDef):
            methods = sum(
                isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)) for child in node.body
            )
            items.append(
                PluginItem(
                    title=f"class {node.name}",
                    subtitle=f"{methods} method(s) · line {node.lineno}",
                    path=ctx.active_file,
                    line=node.lineno,
                )
            )
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            prefix = "async def" if isinstance(node, ast.AsyncFunctionDef) else "def"
            items.append(
                PluginItem(
                    title=f"{prefix} {node.name}()",
                    subtitle=f"line {node.lineno}",
                    path=ctx.active_file,
                    line=node.lineno,
                )
            )

    return PluginCommandResult(
        summary=f"{len(items)} top-level symbol(s) in {ctx.active_file}",
        items=items,
    )
