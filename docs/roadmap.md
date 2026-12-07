# PyForge — Vision, Starting Idea, and Zero-to-Finish Roadmap

> **Status:** `v1.8.0` Released — Phases 0–8 + `v1.1`–`v1.8` Complete · `v1.9.0` Planned  
> **Project:** PyForge — An original, Python-first Code Editor & IDE (MIT License)  
> **Architecture Blueprint:** [`architecture.md`](./architecture.md) · **Tech Stack:** [`tech-stack.md`](./tech-stack.md)

---

## 1. The Core Idea: What Makes PyForge Unique?

Rather than cloning PyCharm or Visual Studio, **PyForge** has its own identity, workflow philosophy, and architecture:

- **Python-First, Multi-Language Ready:** Deep, zero-configuration support for Python environments (`venv`, `uv`, `poetry`, `conda`), testing (`pytest`), linting/formatting (`ruff`), and interactive execution — while staying open to any language through open protocols (LSP, DAP).
- **Decoupled Backend + Lightweight UI:** A Python-powered **Core Engine (Backend)** manages workspace indexing, language servers, debugging, terminals, Git, and plugins. The UI stays thin, fast, and responsive.
- **Workbench & Focus Design:** Instead of overwhelming toolbars, PyForge adapts to what you are doing:
  - **Code Mode:** Distraction-free editing with smart inline hints and quick navigation.
  - **Run & Lab Mode:** Live Python Scratchpad / `# %%` inline cell runner (`Shift+Enter` runs selections or cells directly inside normal `.py` files).
  - **Debug Mode:** Focused breakpoints, call stack, variable inspector, and watch pane that appear when debugging.
- **Zero-Friction Environment Ribbon:** Automatic detection of virtual environments and Python versions with one-click switching right in the bottom status bar.
- **Python-Native Plugins:** Python developers can extend PyForge by writing plugins in pure Python via `plugin.toml` + `pyforge.plugin_sdk`.

---

## 2. How to Start (The Right Way)

Building an IDE from scratch can become overwhelming if you try to build every feature at once. The best way to start is a **Vertical Slice (Walking Skeleton)**:

1. **Freeze your architecture choice first** (Hybrid: Python Backend + Web/Tauri UI — see [`tech-stack.md`](./tech-stack.md) and [`architecture.md`](./architecture.md)).
2. **Build the smallest usable editor first:**
   - Open a project folder and display a file tree.
   - Open, edit, syntax-highlight, and save a `.py` file.
   - Click **Run** and see live stdout/stderr output in a bottom panel.
3. **Dogfood PyForge early:** Use PyForge on its own codebase to discover real UX friction and prioritize what matters next.

---

## 3. Zero-to-Finish Roadmap

### Phase 0: Vision, Design & Project Foundation
*Goal: Define the blueprint before writing application code.*

- [x] Finalize core architecture choice (Hybrid: Python FastAPI backend + React/TypeScript/CodeMirror 6 UI + Tauri v2 target).
- [x] Design PyForge's visual identity ("Minimal Forge" dark theme, flame emblem, amber accents, layout spec).
- [x] Write a lightweight Architecture Decision Record (ADR) for IPC protocol (REST + WebSockets / JSON-RPC 2.0 in `docs/architecture.md`).
- [x] Initialize Git repository, GitHub remote (`DilshadGit/PyForge`), and monorepo layout (`backend/`, `frontend/`, `docs/`, `plugins/`).
- [x] Set up local developer tooling: `uv`, `pnpm`, `ruff`, `pytest`, and `vitest`.
- [x] Add GitHub Actions CI workflow (`.github/workflows/ci.yml` running backend Ruff/Pytest and frontend Typecheck/Vitest/Build) *(optional: local pre-commit hooks)*.
- [x] Choose an open-source license (MIT `LICENSE`) and define coding conventions.

### Phase 1: Walking Skeleton (Shell + Backend Bridge)
*Goal: Connect the UI to the Python core backend cleanly.*

- [x] Create the Python backend server lifecycle (FastAPI lifespan startup, `/api/health`, graceful shutdown + `timeout_graceful_shutdown=3`).
- [x] Establish the API communication layer between UI and Python backend (typed REST + WebSockets + Bearer/WS session token auth).
- [x] Implement Workspace Manager (open folder, track recent projects in SQLite, skip ignored dirs).
- [x] Build File System APIs (lazy directory tree, UTF-8 read/write with `mtime` conflict guard, create/rename/delete, path-traversal protection).
- [x] Add live file-system watching (`watchfiles`) broadcasting `fs.changed` over `/ws/events` so external edits refresh immediately.
- [x] Build the base window layout: Activity Rail, Sidebar (File Explorer), Center (Editor Tabs), Bottom Drawer, Status Bar.

### Phase 2: Core Code Editor Experience
*Goal: Make writing and navigating code feel fast, smooth, and dependable.*

- [x] Integrate **CodeMirror 6** with multi-tab support, Minimal Forge theme, dirty-file dots, and `Ctrl+S` save.
- [x] Add syntax highlighting for Python, JSON, Markdown, TOML, YAML, HTML, CSS, JavaScript, and TypeScript.
- [x] Implement essential editor features:
  - [x] Line numbers, active line highlight, bracket matching, code folding, undo/redo, multi-cursor, auto-closing brackets.
  - [x] In-file Find & Replace (CodeMirror search panel).
  - [x] Project-wide fast search (`Ctrl+Shift+F`, powered by `ripgrep` with pure-Python fallback, case & regex toggles, jump-to-line).
  - [x] Project-wide Search & Replace across multiple files (`POST /api/search/replace` + collapsible Replace UI in Search sidebar).
- [x] Add split views (side-by-side / stacked editor groups).
- [x] Implement Auto-Save (configurable delay) and persistent user settings (`Ctrl+,` Settings modal backed by SQLite `/api/settings`).

### Phase 3: Python Intelligence & Language Server Protocol (LSP)
*Goal: Upgrade from a text editor to a true smart IDE.*

- [x] Build a generic **LSP Client Manager** in the Python backend (`lsp_manager.py`, `/api/lsp/status`, bidirectional `WS /ws/lsp/{language}`).
- [x] Connect Python language intelligence (**`basedpyright`**):
  - [x] Type-aware autocomplete (auto-triggered on `.`, public attributes ranked above `__dunder__`).
  - [x] Hover documentation & type signatures (Minimal Forge hover card).
  - [x] Go to Definition (`F12`, `Ctrl+Click`, and Command Forge — jumps across workspace files and into `.venv` packages).
  - [x] AST Outline view of active Python file (via `python-metrics` plugin).
  - [x] Find All References (`Shift+F12` + Bottom Drawer References panel) & Rename Symbol UI (`F2` + multi-file `WorkspaceEdit` modal).
- [x] Integrate **Ruff** for real-time linting diagnostics (live inline wavy squiggles, hover rule tooltips, Ruff Problems popover) and Format-on-Save (`Fmt: On/Off` + manual Format).
- [x] Add multi-language LSP configuration UI so users can plug in servers for TypeScript, Rust, Go, C/C++, etc.

### Phase 4: Execution, Environments & Integrated Terminal
*Goal: Run code, manage Python environments, and use a real shell inside PyForge.*

- [x] Build the **Python Environment Detector**: auto-discover `uv`, `.venv`, `poetry`, `conda`, and system Python interpreters.
- [x] Create the **Smart Python Environment Ribbon** in the status bar with 1-click interpreter switching and installed package viewer / `pip install` popover.
- [x] Implement Run execution (1-click Run active `.py` file / `Ctrl+Enter`, `-m` modules, custom args, saved Run Configurations UI, and `.env` loader).
- [x] Build **Integrated PTY Terminal** (Linux/macOS `pty` & Windows `pywinpty` backend with job control, resize, automatic `.venv` activation, streamed over WebSockets to **`xterm.js`** in persistent bottom drawer, `` Ctrl+` ``).
- [x] Add 1-click **`pytest` Runner** and structured **Test Explorer** sidebar (pass/fail/skip tree + jump-to-traceback).

### Phase 5: Interactive Debugging (DAP)
*Goal: Full visual debugging experience for Python (and extensible to other languages).*

- [x] Implement a **Debug Adapter Protocol (DAP)** client in the Python backend (`dap_manager.py`, `/api/debug/*`, `WS /ws/debug/{session_id}`).
- [x] Integrate **`debugpy`** for Python debugging using the active Environment Ribbon interpreter.
- [x] Build debugger UI controls & panels:
  - [x] Clickable gutter breakpoints (`F9`) + Breakpoints overview panel + amber paused execution-line highlight (`▶`).
  - [x] Continue (`F5`), Step Over (`F10`), Step Into (`F11`), Step Out (`Shift+F11`), Pause, and Stop (`Shift+F5`).
  - [x] Call Stack viewer, expandable Locals/Globals Variable inspector, and Watch / Evaluate expression console.
  - [x] Conditional breakpoints, logpoints, and Debug Restart shortcut (`Ctrl+Shift+F5`).

### Phase 6: Developer Workflow & Signature PyForge Features
*Goal: Polish daily workflow and deliver what makes PyForge stand out.*

- [x] **Command Forge (Command Palette):** Fuzzy search across workspace files (`Ctrl+P`) and editor/Git/Debug/Lab/Plugin actions (`Ctrl+Shift+P` or `>`).
- [x] **Git Workbench:** Status-bar branch switcher & new-branch creation, Source Control sidebar with changed-file badge, Unified & Side-by-Side Diff Viewer, per-file/bulk/hunk stage & unstage, commit composer, pull/push, inline Git blame, and Recent Commits history.
- [x] **Live Python Scratchpad / Inline Cell Runner (`Lab`):** Persistent Python kernel inheriting active interpreter, `Shift+Enter` selection / `# %%` cell execution, Kernel Vars inspector, and Reset Kernel.
- [x] **Themes & Editor Settings (`Ctrl+,`):** Minimal Forge Dark & Light themes, live font size slider, Format-on-Save, Auto-Save, and Preset Keymaps (Default, VS Code, PyCharm, Vim).
- [x] **Workspace State & Session Restore:** Automatically persist and restore open tabs, active tab, breakpoints, sidebar view, and bottom drawer state per workspace via SQLite (`/api/workspace/session`).

### Phase 7: Plugin System & Extensibility
*Goal: Let users and contributors extend PyForge cleanly in Python.*

- [x] Design a versioned **PyForge Plugin API** (`pyforge.plugin_sdk` v1.0: `PluginContext`, `PluginItem`, `PluginCommandResult`, `PluginStatusWidget`, `PluginTheme`, dynamic Command Forge commands, and `on_file_open` / `on_file_save` lifecycle hooks).
- [x] Build a plugin loader (`plugin_service.py`) with lifecycle management (enable/disable persisted in SQLite, reload) and error isolation so a buggy plugin cannot crash PyForge.
- [x] Add `plugin.toml` manifest format, automatic discovery for built-in (`plugins/`) and workspace-local (`.pyforge/plugins/`) plugins, and `.zip` / URL plugin installer UI.
- [x] Build 3 official reference plugins (`todo-scanner`, `sqlite-inspector`, `python-metrics`) to validate the SDK.

### Phase 8: Performance, Packaging & Public Release
*Goal: Make PyForge fast, rock-solid, easy to install, and ready for real users.*

- [x] **Tauri v2 Native Desktop Shell (`src-tauri/`):** Wrap frontend + managed Python backend sidecar (`cargo check`, `cargo build`, and managed sidecar `/api/health` launch verified).
- [x] **Performance & Stability Audit:**
  - [x] Frontend bundle code-splitting (`manualChunks` separating React, CodeMirror, xterm, and Lucide icons).
  - [x] Startup time optimization & large-file / large-repository stress testing (`scripts/bench_perf.py`, `tests/test_perf_stability.py`).
  - [x] Memory leak profiling on both backend and UI (bounded `RunService`/`DapManager`/`PtyService` histories & sessions, `MAX_RUN_CHUNKS` ring buffer, `CodeEditor` & `lspClient` cleanup).
- [x] **Cross-Platform Packaging:**
  - Bundle the Python backend sidecar (`backend/pyforge_sidecar.py`, `scripts/build-sidecar.sh` via PyInstaller, `src-tauri/tauri.bundle.conf.json`).
  - Build native installers via `scripts/build-desktop.sh`: Linux (`.AppImage`, `.deb`), Windows (`.msi` / `.exe`), macOS (`.dmg`).
- [x] **Auto-Update & Crash Reporting:** Opt-in local crash logs (`crashes.jsonl`, `ErrorBoundary`, global error/rejection capture) and GitHub Releases update check (`GET /api/updates/check`, status-bar badge, Settings controls).
- [x] **Core Documentation:** User Guide (`docs/user-guide.md`), Plugin Developer Guide (`docs/plugin-development.md`), and updated `README.md` *(future: demo videos & v1.0 release announcement)*.

---

## 4. Milestone Progress Summary

| Milestone | Roadmap Phases | Status | Highlights |
| :--- | :--- | :---: | :--- |
| **v0.1 — Walking Skeleton** | Phases 0–1, 2 (base), 4 (base) | ✅ Done | FastAPI engine, File Explorer, CodeMirror 6 Minimal Forge UI, Smart Python Env Ribbon, live Run/`pytest` Console. |
| **Milestone 2 — Editor Productivity** | Phases 2–3 | ✅ Done | Live Ruff inline squiggles & Format-on-Save, Project-Wide Search (`Ctrl+Shift+F`), Command Forge (`Ctrl+P` / `Ctrl+Shift+P`). |
| **Milestone 3 — Python Intelligence** | Phase 3 | ✅ Done | `basedpyright` LSP autocomplete, hover type cards, cross-file `F12` / `Ctrl+Click` Go to Definition. |
| **Milestone 4 — Integrated Terminal** | Phase 4 | ✅ Done | Real Linux PTY shell streamed to `xterm.js` in persistent bottom drawer with automatic `.venv` activation. |
| **Milestone 5 — Visual Debugger** | Phase 5 | ✅ Done | `debugpy` DAP client, clickable breakpoint gutter (`F9`), stepping (`F5`/`F10`/`F11`), Call Stack, Locals/Globals, Watch/Evaluate. |
| **Milestone 6 — Git Workbench** | Phase 6 | ✅ Done | Source Control sidebar, Unified Diff Viewer, stage/unstage/commit, Recent Commits, status-bar Branch Switcher. |
| **Milestone 7 — Plugins & Scratchpad** | Phases 6–7 | ✅ Done | Versioned Python Plugin SDK (`plugin.toml`), Plugins sidebar, 3 official plugins, Live Python Scratchpad + `Shift+Enter` `# %%` Cell Runner. |
| **Milestone 8 — Packaging & v1.0** | Phase 8 + Polish | ✅ Done | GitHub Actions CI, bundle splitting, settings/session restore, Tauri v2 desktop shell, installers, perf audit, opt-in crash logs, update checks, and docs. |

---

## 5. Recommended Next Steps (v1.0 & Beyond)

> **Engineering Rule:** Update [`building-pyforge.md`](./building-pyforge.md) with a new chapter whenever a milestone or feature below is implemented.

1. **First — Ship `v1.0.0` Now (Highest Priority):**
   - Run `./scripts/build-desktop.sh`, smoke-test the `.deb` / `.AppImage` installer, and publish the `v1.0.0` GitHub Release (which activates the built-in update checker).
   - Dogfood PyForge on a real Python project for a few days to catch any real-world UX friction before adding more features.
2. **Second — High-Impact Python IDE Upgrades (`v1.1`):**
   - **Structured `pytest` Test Explorer:** Parse pass/fail/skip results into a clickable tree with jump-to-traceback.
   - **Saved Run Configurations + `.env` Loader:** Named run profiles with custom args, working directory, and `.env` injection.
3. **Third — Git & Editor Polish (`v1.2`–`v1.3` ✅ Done):**
   - **Git Pull/Push, Hunk Staging, Inline Blame & Side-by-Side Diff:** Complete daily Git workflows without leaving the workbench.
   - **Multi-Language Highlighting & Preset Keymaps:** TOML / YAML / JS / TS / HTML / CSS modes, Default / VS Code / PyCharm / Vim keymaps, Plugin Installer/Widgets/Hooks/Themes, Windows `pywinpty`, and cross-platform GitHub Release workflow.
4. **Fourth — Project & Package Productivity (`v1.4.0` 🚧 In Progress):**
   - [x] **Ruff Auto-Fix & Linux Desktop Rendering Fix** (`POST /api/ruff/fix`, **Fix All** UI, `WEBKIT_DISABLE_DMABUF_RENDERER=1`, Vite chunk fix).
   - [x] **In-App 1-Click Desktop Upgrade** (`tauri-plugin-updater` + signed GitHub Releases).
   - [x] **New Python Project Wizard** (6 framework templates, auto `.venv` + latest `pip`, `README.md`/`.gitignore`, Git/GitHub setup).
   - [x] **Python Packages Browser** (dedicated Activity Rail **Library** & **Installed** view with Install/Upgrade/Uninstall).
   - [x] **Direct Header/Status-Bar Upgrade Action & Error Alert Banners** (`Upgrade to v...` status-bar trigger + `RunErrorAlert` banner).
   - [x] **Spell Check for Comments, Docstrings & Markdown** (`spellCheck.ts` CodeMirror 6 extension + Command Forge toggle).
5. **Fifth — Docs & Navigation Polish (`v1.5.0` ✅ Feature-Complete):**
   - [x] **Markdown Live Preview (`Ctrl+Shift+V`)** (`MarkdownPreview.tsx` side-by-side preview + relative `.md` navigation).
   - [x] **Editor Breadcrumbs & Go-to-Line (`Ctrl+G`)** (`EditorBreadcrumbs.tsx` + `Ctrl+G` dialog).
   - [x] **Workspace-Wide Ruff Check / Fix All & `requirements.txt` Export** (`/api/ruff/workspace-*`, `/api/envs/export-requirements`).
   - [x] **Local AI / Traceback Explainer** (`/api/ai/explain` + `AiExplainModal.tsx`).
6. **Sixth — Python + Web Workflows (`v1.6.0` ✅ Feature-Complete):**
   - [x] **Built-in SQLite / Database Viewer** (`DatabasePanel.tsx` + `/api/db/*`).
   - [x] **Built-in HTTP / API Tester** (`HttpTesterPanel.tsx` + `/api/http/request`).
   - [x] **Pytest Coverage View** (`TestExplorerPanel.tsx` + `/api/tests/coverage`).
7. **Seventh — Coverage Gutter, Docker & Inline Quick-Fix (`v1.7.0` ✅ Feature-Complete):**
   - [x] **Coverage Gutter Highlights** (`coverageGutter.ts` uncovered line markers).
   - [x] **Docker / Compose Panel** (`DockerPanel.tsx` + `/api/docker/*`).
   - [x] **Inline Quick-Fix Lightbulb** (`ruffDiagnostics.ts` hover `💡 Quick Fix`).
8. **Eighth — GitHub & GitLab Accounts (`v1.8.0` ✅ Feature-Complete):**
   - [x] **GitHub & GitLab PAT Account Linking** (`GitAccountsModal.tsx`, `git_accounts_service.py`, `/api/git/accounts*`).
   - [x] **Automatic HTTPS `GIT_ASKPASS` Pull/Push & Auto-Push on Commit** (`GitPanel.tsx`, `git_service.py`).
   - [x] **Create Remote Repo & Link Origin** (GitHub & GitLab REST APIs).
   - [x] **GitHub & GitLab Provider Icons** (`GitProviderIcon.tsx` in Source Control & Accounts Modal).
9. **Ninth — SQL, PostgreSQL, DevOps, Web & ML Stacks (`v1.9.0` 📋 Planned):**
   - [ ] **SQL, Shell, Dockerfile & Config Highlighting (`CodeEditor.tsx`):** Add `@codemirror/lang-sql` (`.sql`, PostgreSQL & SQLite dialects), `@codemirror/legacy-modes` Shell (`.sh`, `.bash`, `.zsh`, `.env*`), Dockerfile (`Dockerfile`, `*.dockerfile`, `Containerfile`), and INI/Conf (`.ini`, `.cfg`, `.conf`).
   - [ ] **PostgreSQL Database Viewer (`DatabasePanel.tsx`, `db_service.py`, `api/db.py`):** Add `postgresql://` connection profiles (saved in SQLite `db_connections` with masked credentials + SSL toggle + Test Connection), schema/table/foreign-key browser, read-only `SELECT`/`EXPLAIN` safety guard (with opt-in write mode), **CSV/JSON query export**, and 1-click **"Connect from `.env` / `docker-compose.yml`"** auto-discovery.
   - [ ] **Curated DevOps, ML, Database & Web Stack Presets (`NewProjectModal.tsx`, `PackagesPanel.tsx`, `env_service.py`):** Keep the core desktop installer ~34 MB while offering 1-click `.venv` stack bundle installs and new Project Wizard templates:
     - **ML / AI Stack:** `numpy`, `pandas`, `scikit-learn`, `matplotlib`, `polars`, `torch`, `transformers`, `ipykernel`.
     - **Database / ORM Stack:** `sqlalchemy`, `alembic`, `psycopg[binary]`, `asyncpg`, `sqlmodel`, `redis`.
     - **DevOps / Cloud Stack:** `ansible`, `boto3`, `paramiko`, `pydantic-settings`, `python-dotenv`, `rich`, `httpx`.
     - **Web / Full-Stack:** `fastapi`, `uvicorn[standard]`, `jinja2`, `playwright` + JS/HTML/CSS starter templates.
   - [ ] **Live Lab Rich Output (`ScratchpadPanel.tsx`, `scratchpad_service.py`):** Render `pandas.DataFrame` as interactive HTML tables and `matplotlib` figures as inline PNGs inside `# %%` cell results instead of plain text `repr()`.
   - [ ] **System Tools & Runtime Health Check (`SettingsModal.tsx`, `GET /api/health/tools`):** Built-in diagnostics panel checking availability & versions of `git`, `uv`, `ruff`, `basedpyright`, `pytest`, `debugpy`, `rg`, `docker`, `psql`, and `ollama` with 1-click fix/install hints.
   - [ ] **`.env` Secret Masking & Pre-Commit Guard (`CodeEditor.tsx`, `GitPanel.tsx`):** Mask sensitive values (`*_KEY`, `*_TOKEN`, `*_PASSWORD`, `DATABASE_URL`) in `.env` files with a reveal toggle and warn before staging/committing `.env` files.

---

## Active Release Checklist (`v1.9.0` Next)

- [x] **`v1.8.0` Released & Tagged:** `GitAccountsService` (`git_accounts_service.py`), `GitAccountsModal.tsx`, `GitProviderIcon.tsx`, `GIT_ASKPASS` pull/push, `Commit & Push`, 40 backend tests + 17 frontend tests passing, tagged `v1.8.0`.
- [ ] **Step 1 — Editor Modes (`CodeEditor.tsx`):** Install `@codemirror/lang-sql` and wire SQL, Shell, Dockerfile, and INI/Conf syntax highlighting.
- [ ] **Step 2 — PostgreSQL Viewer & Auto-Discovery (`db_service.py`, `DatabasePanel.tsx`):** Add `psycopg` / connection profiles, `.env` & Compose `DATABASE_URL` discovery, and CSV/JSON export.
- [ ] **Step 3 — Stack Presets, Lab Rich Output & Tools Health Check (`env_service.py`, `PackagesPanel.tsx`, `NewProjectModal.tsx`, `ScratchpadPanel.tsx`, `SettingsModal.tsx`):** Implement bundle installs, DataFrame/plot rendering, and `/api/health/tools`.
- [ ] **Step 4 — Docs & Release `v1.9.0`:** Update `docs/building-pyforge.md`, `docs/build-log.md`, `docs/user-guide.md`, `README.md`, and bump/tag `v1.9.0`.
