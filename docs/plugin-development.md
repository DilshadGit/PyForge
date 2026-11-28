# PyForge Plugin Developer Guide

PyForge plugins are written in **pure Python** — no separate build toolchain required. Plugins are isolated so a broken plugin reports an error badge without crashing the editor.

---

## 1. Where PyForge Discovers Plugins

PyForge scans two directories automatically on startup, workspace open, and **Reload Plugins**:
1. **Built-in plugins:** `<pyforge-repo>/plugins/<plugin-id>/plugin.toml`
2. **Workspace-local plugins:** `<your-project>/.pyforge/plugins/<plugin-id>/plugin.toml`

---

## 2. Minimal Plugin Structure

Create a folder under `.pyforge/plugins/my-helper/` with two files:

### `plugin.toml`
```toml
[plugin]
id = "my-helper"
name = "My Project Helper"
version = "0.1.0"
api_version = "1.0"
description = "Automates a custom check for my Python repository."
author = "Your Name"
entry = "main.py"

[[commands]]
id = "check_imports"
title = "Check Forbidden Imports"
description = "Find forbidden imports across the project"
handler = "check_imports"
```

### `main.py`
```python
from pyforge.plugin_sdk import PluginCommandResult, PluginContext, PluginItem


def check_imports(ctx: PluginContext) -> PluginCommandResult:
    items: list[PluginItem] = []

    for py_file in ctx.workspace_root.rglob("*.py"):
        if ".venv" in py_file.parts:
            continue
        rel = py_file.relative_to(ctx.workspace_root).as_posix()
        for line_no, line in enumerate(py_file.read_text(encoding="utf-8").splitlines(), start=1):
            if "import pdb" in line:
                items.append(
                    PluginItem(
                        title="Found leftover pdb import",
                        subtitle=f"{rel}:{line_no}",
                        path=rel,
                        line=line_no,
                    )
                )

    return PluginCommandResult(
        summary=f"Found {len(items)} leftover pdb import(s)",
        items=items,
    )
```

---

## 3. Plugin SDK Reference (`pyforge.plugin_sdk` v1.0)

| Type | Fields | Purpose |
| :--- | :--- | :--- |
| `PluginContext` | `workspace_root: Path`, `active_file: str \| None`, `active_content: str \| None`, `python_executable: str \| None` | Passed to every command handler automatically. |
| `PluginItem` | `title: str`, `subtitle: str = ""`, `path: str \| None = None`, `line: int \| None = None` | Rendered as a result row in the Plugins sidebar; setting `path` + `line` makes it click-to-jump in CodeMirror. |
| `PluginCommandResult` | `summary: str`, `items: list[PluginItem]`, `output: str = ""` | Return value displayed in the Plugins sidebar and toast notification. |

*(Handlers may also return a plain `dict` with `summary`, `items`, and `output` keys, or a `str`.)*

---

## 4. Lifecycle, Isolation & Command Forge

- **Enable / Disable:** Persisted in PyForge's local SQLite store; disabled plugins are unloaded and blocked from execution.
- **Hot Reload:** Click the **Reload** icon in the Plugins sidebar (or run `Reload Python Plugins` in Command Forge) after editing your plugin code.
- **Command Forge Integration:** Every command from an enabled plugin automatically appears in `Ctrl+Shift+P` under `Plugin: <Plugin Name>`.
- **Timeouts:** Handlers run off the FastAPI event loop (`asyncio.to_thread`) with a 15-second timeout.

---

## 5. Official Reference Plugins

Explore the three built-in reference plugins in `plugins/` for real examples:
- [`plugins/todo-scanner`](../plugins/todo-scanner/main.py) — Regex scanning across workspace & active file buffer
- [`plugins/sqlite-inspector`](../plugins/sqlite-inspector/main.py) — Read-only SQLite schema & row-count inspection
- [`plugins/python-metrics`](../plugins/python-metrics/main.py) — Python `ast` metrics & active-file symbol outline
