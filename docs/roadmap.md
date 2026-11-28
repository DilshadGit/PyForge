# PyForge — Vision, Starting Idea, and Zero-to-Finish Roadmap

> **Status:** Architecture Locked (Pre-Development)  
> **Project:** PyForge — An original, Python-first Code Editor & IDE (MIT License)  
> **Architecture Blueprint:** [`architecture.md`](./architecture.md) · **Tech Stack:** [`tech-stack.md`](./tech-stack.md)

---

## 1. The Core Idea: What Makes PyForge Unique?

Rather than cloning PyCharm or Visual Studio, **PyForge** should have its own identity, workflow philosophy, and architecture:

- **Python-First, Multi-Language Ready:** Deep, zero-configuration support for Python environments (`venv`, `uv`, `poetry`, `conda`), testing (`pytest`), linting/formatting (`ruff`), and interactive execution — while staying open to any language through open protocols (LSP, DAP, Tree-sitter).
- **Decoupled Backend + Lightweight UI:** A Python-powered **Core Engine (Backend)** manages workspace indexing, language servers, debugging, terminals, Git, and plugins. The UI stays thin, fast, and responsive.
- **Workbench & Focus Design:** Instead of overwhelming toolbars, PyForge adapts to what you are doing:
  - **Code Mode:** Distraction-free editing with smart inline hints and quick navigation.
  - **Run & Lab Mode:** Side-by-side live Python scratchpad / inline cell runner (run snippets or selected lines directly inside normal `.py` files).
  - **Debug Mode:** Focused breakpoints, call stack, variable inspector, and watch pane that appear only when debugging.
- **Zero-Friction Environment Ribbon:** Automatic detection of virtual environments, installed packages, and Python versions with one-click switching right in the bottom status bar.
- **Python-Native Plugins:** Python developers can extend PyForge by writing plugins in Python — no need to learn an obscure extension ecosystem just to automate their editor.

---

## 2. How to Start (The Right Way)

Building an IDE from scratch can become overwhelming if you try to build every feature at once. The best way to start is a **Vertical Slice (Walking Skeleton)**:

1. **Freeze your architecture choice first** (Hybrid: Python Backend + Web/Tauri UI, *or* Pure Python with PySide6 — see [`tech-stack.md`](./tech-stack.md)).
2. **Build the smallest usable editor in 2–4 weeks:**
   - Open a project folder and display a file tree.
   - Open, edit, syntax-highlight, and save a `.py` file.
   - Click **Run** and see live stdout/stderr output in a bottom panel.
3. **Dogfood PyForge early:** As soon as PyForge can edit and run Python files reliably, start using it on small scripts to discover real UX friction and prioritize what matters next.

---

## 3. Zero-to-Finish Roadmap

### Phase 0: Vision, Design & Project Foundation
*Goal: Define the blueprint before writing application code.*

- [ ] Finalize core architecture choice (Hybrid Python+Tauri/UI vs. Pure Python/PySide6).
- [ ] Design PyForge's visual identity (logo, color palette, dark/light themes, layout wireframes).
- [ ] Write a lightweight Architecture Decision Record (ADR) for IPC protocol (JSON-RPC / WebSockets / REST).
- [ ] Initialize Git repository, monorepo folder structure (`backend/`, `frontend/` or `ui/`, `docs/`, `plugins/`, `tests/`).
- [ ] Set up developer tooling: `uv` or `venv`, `ruff` (linting/formatting), `pytest`, pre-commit hooks, and CI workflow.
- [ ] Choose an open-source or commercial license and define coding conventions.

### Phase 1: Walking Skeleton (Shell + Backend Bridge)
*Goal: Connect the desktop window to the Python core backend cleanly.*

- [ ] Create the Python backend server lifecycle (startup, health check, graceful shutdown).
- [ ] Establish the IPC / API communication layer between UI and Python backend.
- [ ] Implement Workspace Manager (open folder, track recent projects, respect `.gitignore`).
- [ ] Build File System APIs (list directory tree, read/write UTF-8 files, create/rename/delete files & folders).
- [ ] Add live file-system watching so external file changes reflect immediately in the UI.
- [ ] Build the base window layout: Sidebar (File Explorer), Center (Editor Tabs), Bottom (Output/Logs), Status Bar.

### Phase 2: Core Code Editor Experience
*Goal: Make writing and navigating code feel fast, smooth, and dependable.*

- [ ] Integrate the editor component (CodeMirror 6 / Monaco / QScintilla) with multi-tab support and dirty-file indicators.
- [ ] Add Tree-sitter syntax highlighting (Python first, then JSON, Markdown, TOML, YAML, HTML/CSS/JS/TS).
- [ ] Implement essential editor features:
  - Line numbers, active line highlight, bracket matching, code folding, indentation guides.
  - Undo/redo stack, multi-cursor editing, comment toggling, auto-closing brackets/quotes.
  - In-file Find & Replace (with regex and case-sensitivity).
  - Project-wide fast search & replace (powered by `ripgrep`).
- [ ] Add split views (side-by-side / stacked editor groups).
- [ ] Implement auto-save, unsaved-change recovery, and user settings persistence (`settings.json` / SQLite).

### Phase 3: Python Intelligence & Language Server Protocol (LSP)
*Goal: Upgrade from a text editor to a true smart IDE.*

- [ ] Build a generic **LSP Client Manager** in the Python backend (spawn servers, route JSON-RPC messages, handle crashes/restarts).
- [ ] Connect Python language intelligence (`basedpyright` / `pyright` or `jedi-language-server`):
  - Intelligent autocomplete & parameter hints.
  - Hover documentation & type info.
  - Go to Definition, Find All References, Rename Symbol.
  - Outline view (classes, functions, methods in current file).
- [ ] Integrate **Ruff** for real-time linting diagnostics (inline squiggles + Problems panel) and format-on-save.
- [ ] Add multi-language LSP configuration so users can plug in servers for TypeScript, Rust, Go, C/C++, etc.

### Phase 4: Execution, Environments & Integrated Terminal
*Goal: Run code, manage Python environments, and use a real shell inside PyForge.*

- [ ] Build the **Python Environment Detector**: auto-discover system Python, `.venv`, `uv`, `poetry`, and `conda` environments.
- [ ] Create the Environment Ribbon in the status bar + visual package/dependency viewer.
- [ ] Implement Run Configurations (run active file, module `python -m`, custom args, `.env` file loading).
- [ ] Build a cross-platform **Integrated Terminal** using PTY on the backend streamed over WebSockets to the UI.
- [ ] Add an integrated **Test Runner** (`pytest` discovery, pass/fail tree, re-run failed tests, jump to traceback).

### Phase 5: Interactive Debugging (DAP)
*Goal: Full visual debugging experience for Python (and extensible to other languages).*

- [ ] Implement a **Debug Adapter Protocol (DAP)** client in the Python backend.
- [ ] Integrate `debugpy` for Python debugging.
- [ ] Build debugger UI controls & panels:
  - Gutter breakpoints, conditional breakpoints, and logpoints.
  - Step Over, Step Into, Step Out, Continue, Pause, Restart, Stop.
  - Call Stack viewer, Local/Global Variable inspector, Watch expressions, Debug Console (evaluate expressions live).

### Phase 6: Developer Workflow & Signature PyForge Features
*Goal: Polish daily workflow and deliver what makes PyForge stand out.*

- [ ] **Command Forge (Command Palette):** Fuzzy search across files, symbols, settings, and editor actions (`Ctrl+Shift+P` / `Ctrl+P`).
- [ ] **Git Integration:** Branch switcher, changed files view, side-by-side diff viewer, stage/unstage hunks, commit, pull/push, inline Git blame.
- [ ] **Live Python Scratchpad / Inline Runner:** Execute highlighted code or `# %%` cells interactively in a persistent Python kernel and inspect results inline.
- [ ] **Custom Themes & Keymaps:** Theme editor, preset keybindings (PyForge default, VS Code-like, PyCharm-like, Vim mode).
- [ ] **Workspace State & Session Restore:** Reopen tabs, cursor positions, open terminals, and split layouts automatically.

### Phase 7: Plugin System & Extensibility
*Goal: Let users and contributors extend PyForge cleanly in Python.*

- [ ] Design a versioned **PyForge Plugin API** (commands, panels, editor hooks, status bar widgets, themes, language configs).
- [ ] Build a plugin loader with lifecycle management (enable/disable/reload) and isolation/error boundaries so a buggy plugin cannot crash the IDE.
- [ ] Add a plugin manifest format (`plugin.toml`) and local plugin installer.
- [ ] Build 2–3 official reference plugins (e.g., TODO Highlighter, Database/SQLite Viewer, AI Assistant hook) to validate the API.

### Phase 8: Performance, Packaging & Public Release
*Goal: Make PyForge fast, rock-solid, easy to install, and ready for real users.*

- [ ] **Performance & Stability Audit:**
  - Startup time optimization (lazy-load non-essential services).
  - Large-file and large-repository stress testing.
  - Memory leak profiling on both backend and UI.
- [ ] **Cross-Platform Packaging:**
  - Bundle the Python backend sidecar (PyInstaller / Nuitka / standalone Python runtime).
  - Build native installers: Linux (`.AppImage`, `.deb`), Windows (`.msi` / `.exe`), macOS (`.dmg`).
- [ ] **Auto-Update & Crash Reporting:** Opt-in crash logs and clean update mechanism.
- [ ] **Documentation & Launch:** User guide, plugin developer docs, demo videos, website/README, v1.0 release.

---

## 4. Suggested Milestone Timeline (Solo / Small Team)

| Milestone | Scope | Target Outcome |
| :--- | :--- | :--- |
| **v0.1 — Alpha Skeleton** | Phases 0–2 | Working code editor that opens folders, highlights syntax, edits, and saves files. |
| **v0.3 — Python Coding** | Phases 3–4 | Autocomplete, Ruff linting, environment detection, integrated terminal, Run & pytest. |
| **v0.6 — Full Python IDE** | Phases 5–6 | Full `debugpy` debugger, Git UI, Command Palette, Live Scratchpad. |
| **v0.9 — Extensible Beta** | Phase 7 | Python Plugin API + community testing. |
| **v1.0 — Public Release** | Phase 8 | Packaged cross-platform installers, polished performance, and docs. |
