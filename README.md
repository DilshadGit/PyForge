# PyForge

An original, Python-first Code Editor & IDE built with a decoupled **Python (FastAPI)** core engine, a **React + TypeScript + CodeMirror 6** Minimal Forge UI, and a **Tauri v2** native desktop shell.

> **Download PyForge (`v1.9.0`):** Get native installers for **Linux** (`.deb`, `.AppImage`), **Windows** (`.msi`, `.exe`), and **macOS** (`.dmg`) at **[teachcloud.dev/pyforge](https://teachcloud.dev/pyforge)**.

## Key Features Built (`v1.9.0`)

- **Minimal Forge Editor & Built-in Docs:** CodeMirror 6 with multi-tab & split-pane editing, **File** dropdown & Explorer right-click menu, 4-space Python indentation, **Editor Breadcrumbs** (file path + Python `class`/`def` trail), **Go-to-Line (`Ctrl+G`)**, **Markdown Live Preview (`Ctrl+Shift+V`)** + built-in **Engineering Book (`PyForge.md`) & User Guide** viewer, syntax highlighting for 13+ languages (including **SQL**, **Shell**, **Dockerfile**, and **INI/Conf**), Minimal Forge Dark/Light & plugin themes, Preset Keymaps (Default, VS Code, PyCharm, Vim), Spell Check, Auto-Save, and Session Restore.
- **Python & Multi-Language Intelligence:** `basedpyright` LSP (autocomplete, hover type cards, `F12` Go to Definition, `Shift+F12` Find All References, `F2` Rename Symbol), configurable multi-language LSPs, and live **Ruff** lint squiggles with **Inline `💡 Quick Fix` Lightbulb**, **Fix All** (single-file & workspace-wide), & Format-on-Save.
- **New Python Project Wizard & Packages Browser:** Create Python projects from 8 framework templates (Plain Python, FastAPI, Flask, Django, Typer CLI, Data Science, **ML / AI Lab**, **SQLAlchemy + Postgres API**) with auto `.venv`, latest `pip`, `README.md`/`.gitignore`, and Git/GitHub setup; browse, install **1-click ML / Database / DevOps / Web stack presets**, upgrade, uninstall, and export `requirements.txt` from the **Python Packages** Activity Rail view.
- **Execution, Coverage, Docker, Web/DB Tools & Live Lab:** Saved **Run Configurations** with `.env` loader, resizable/maximizable bottom drawer, Run Console error alert banners + **AI Traceback Explainer** (local Ollama / OpenAI-compatible), structured **`pytest` Test Explorer** + **Line Coverage** & **Editor Coverage Gutter Highlights**, built-in **Docker / Compose Panel**, **SQLite & PostgreSQL Database Viewer** (with `.env` / Compose auto-discovery & CSV/JSON export), **HTTP API Tester**, persistent **Live Python Scratchpad** (`Shift+Enter` `# %%` cells + **DataFrame tables & Matplotlib plots**), **System Tools Health Check**, and cross-platform **Integrated PTY Terminal** (`` Ctrl+` ``).
- **Visual Python Debugger:** `debugpy` (DAP) with clickable breakpoint gutter (`F9`), conditional breakpoints & logpoints, stepping (`F5`/`F10`/`F11`), Debug Restart (`Ctrl+Shift+F5`), Call Stack, Locals/Globals, and Watch/Evaluate.
- **Git Workbench & GitHub / GitLab Accounts:** Source Control sidebar (`Ctrl+Shift+G`), **GitHub & GitLab PAT Account Linking** (create remote repos, automatic HTTPS `GIT_ASKPASS` push/pull, and **Auto-push** on commit), Unified & Side-by-Side Diff Viewer, file & per-hunk stage/unstage, commit composer, Pull/Push, inline active-line Git Blame, Recent Commits, and Branch Switcher.
- **Command Forge, Plugins & In-App Updater:** `Ctrl+P` / `Ctrl+Shift+P` palette, `v1.0` Python Plugin SDK with 3 built-in plugins, opt-in crash logs, and signed GitHub Releases 1-click **Upgrade & Restart**.

## Documentation

- [Installation Guide](docs/install-pyforge.md) — Installing on Linux, Windows, macOS, or running in dev mode
- [Setup & Requirements](requirements.txt) — Fresh-machine prerequisites, backend/frontend setup commands, and troubleshooting
- [User Guide](docs/user-guide.md) — Quick start, keyboard shortcuts, and workflows
- [Commands Reference](docs/Command.md) — Dev mode, Tauri desktop, packaging, and test/benchmark commands
- [Build Log & Branch History](docs/build-log.md) — Chronological index of Steps 1–43
- [Desktop Build Guide (Tauri v2)](docs/desktop-build.md) — Installing Rust/WebKitGTK and building native `.deb`, `.AppImage`, `.msi`, & `.dmg` apps
- [Plugin Developer Guide](docs/plugin-development.md) — Authoring Python plugins with `plugin.toml` & `pyforge.plugin_sdk`
- [Roadmap & Progress](docs/roadmap.md) — Phase 0–8 checklist and milestone history
- [PyForge Engineering Book & Flowcharts](docs/PyForge.md) — Complete guide to how PyForge works, languages, packages & architecture diagrams
- [Architecture Blueprint (ADR)](docs/architecture.md) — Stack decisions, monorepo layout, and API contract
- [Technology Stack & Rationale](docs/tech-stack.md) — Language and framework comparisons

## Quick Start (Dev Mode)

Run both the Python Core Engine and Minimal Forge UI with a single command:

```bash
./scripts/dev.sh
```

*(Automatically syncs `backend/.venv` and `frontend/node_modules` if missing, and falls back to `npm` if `pnpm` is not installed. You can also run `pnpm dev`, or symlink `ln -sf "$(pwd)/scripts/dev.sh" ~/.local/bin/pyforge-dev` once from the repo root for a global `pyforge-dev` command.)*

Or run them in two separate terminals if you prefer separate logs:

```bash
# Terminal 1 — Python Core Engine
uv run --directory backend pyforge-backend

# Terminal 2 — Minimal Forge UI
pnpm --dir frontend dev   # or: npm --prefix frontend run dev
```

Then open `http://127.0.0.1:5173` in your browser and click **Open Folder** to load any local Python project.

### Build & Install Native Desktop App (Linux `.deb`)

```bash
# Fresh install (auto-generates local TAURI_SIGNING_PRIVATE_KEY in ~/.tauri/, builds .deb, and installs)
./scripts/install-desktop.sh

# Clean reinstall / upgrade (deletes old local signing key, removes old py-forge, rebuilds with a new key)
./scripts/reinstall-desktop.sh
```

See [docs/install-pyforge.md](docs/install-pyforge.md) and [requirements.txt](requirements.txt) for Linux system library prerequisites (`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, etc.).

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
