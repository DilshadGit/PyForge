# PyForge

An original, Python-first Code Editor & IDE built with a decoupled **Python (FastAPI)** core engine, a **React + TypeScript + CodeMirror 6** Minimal Forge UI, and a planned **Tauri v2** native desktop shell.

## Key Features Built (`v0.9` Extensible Beta)

- **Minimal Forge Editor:** CodeMirror 6 with multi-tab editing, custom dark & light themes, live font sizing, Auto-Save, and per-workspace Session Restore (open tabs, breakpoints, layout).
- **Python Intelligence:** `basedpyright` LSP (type-aware autocomplete, hover type cards, cross-file `F12` / `Ctrl+Click` Go to Definition) + live **Ruff** inline lint squiggles & Format-on-Save.
- **Smart Python Environment Ribbon:** Auto-discovers `uv`, `.venv`, `poetry`, `conda`, and system interpreters and syncs them across LSP, Runner, Debugger, Scratchpad, and Terminal.
- **Execution & Live Lab:** 1-click Run & `pytest` Console, persistent **Live Python Scratchpad** (`Shift+Enter` executes selections or `# %%` cells with live Kernel Vars), and a real Linux **Integrated PTY Terminal** (`xterm.js`, `` Ctrl+` ``).
- **Visual Python Debugger:** `debugpy` (DAP) with clickable breakpoint gutter (`F9`), stepping (`F5`/`F10`/`F11`), Call Stack, expandable Locals/Globals, and Watch/Evaluate.
- **Git Workbench:** Source Control sidebar (`Ctrl+Shift+G`), Unified Diff Viewer, stage/unstage/commit, Recent Commits, and status-bar Branch Switcher.
- **Command Forge & Python Plugin System:** `Ctrl+P` / `Ctrl+Shift+P` palette + versioned `v1.0` Python Plugin SDK (`plugin.toml`) with 3 built-in reference plugins (`todo-scanner`, `sqlite-inspector`, `python-metrics`).

## Documentation

- [User Guide](docs/user-guide.md) — Quick start, keyboard shortcuts, and workflows
- [Desktop Build Guide (Tauri v2)](docs/desktop-build.md) — Installing Rust/WebKitGTK and building native Linux `.deb` & `.AppImage` apps
- [Plugin Developer Guide](docs/plugin-development.md) — Authoring Python plugins with `plugin.toml` & `pyforge.plugin_sdk`
- [Roadmap & Progress](docs/roadmap.md) — Phase 0–8 checklist and milestone history
- [Architecture Blueprint (ADR)](docs/architecture.md) — Stack decisions, monorepo layout, and API contract
- [Technology Stack & Rationale](docs/tech-stack.md) — Language and framework comparisons

## Quick Start (Dev Mode)

Run the Python Core Engine in one terminal:

```bash
uv run --directory backend pyforge-backend
```

Run the Minimal Forge UI in a second terminal:

```bash
pnpm --dir frontend dev
```

Then open `http://127.0.0.1:5173` in your browser and click **Open Folder** to load any local Python project.

### Running Tests & Checks

```bash
# Backend + plugins lint & tests
uv run --directory backend ruff check pyforge tests ../plugins
uv run --directory backend pytest -v

# Frontend typecheck, tests & code-split production build
pnpm --dir frontend typecheck
pnpm --dir frontend test
pnpm --dir frontend build
```

## License

MIT — see [LICENSE](LICENSE).
