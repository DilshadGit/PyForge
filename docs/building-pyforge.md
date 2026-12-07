# Building PyForge: The Complete Step-by-Step Engineering Book

> **Project:** PyForge — An original, Python-first Code Editor & IDE (MIT License)  
> **Repository Layout:** `backend/` (Python FastAPI Core Engine) · `frontend/` (React + TypeScript + CodeMirror 6 UI) · `plugins/` (Built-in Python Plugins) · `src-tauri/` (Tauri v2 Native Desktop Shell) · `docs/` (Architecture & Guides)

This book documents **every step taken from the initial walking skeleton to the current state**, including all architectural decisions, every package installed (and *why* it was chosen), and the exact changes made in each milestone.

---

## Part I — Technology Stack & Package Inventory

### 1. Backend Python Packages (`backend/pyproject.toml`)

Managed with **`uv`** (`requires-python >= 3.12`) and **`hatchling`** as the build backend.

| Package | Version Constraint | Why It Was Installed |
| :--- | :--- | :--- |
| `fastapi` | `>=0.115.0` | High-performance async REST + WebSocket framework for the decoupled Python Core Engine. Provides automatic OpenAPI schemas and lifespan management. |
| `uvicorn[standard]` | `>=0.34.0` | ASGI server powering FastAPI with WebSocket support (`websockets`/`wsproto`) and clean `timeout_graceful_shutdown`. |
| `pydantic` | `>=2.10.0` | Typed request/response validation and serialization across all API endpoints and WebSocket payloads. |
| `pydantic-settings` | `>=2.7.0` | Environment-driven configuration (`PYFORGE_HOST`, `PYFORGE_PORT`, `PYFORGE_TOKEN`, `PYFORGE_DATA_DIR`, `PYFORGE_DEV_MODE`). |
| `watchfiles` | `>=1.0.0` | Rust-backed filesystem watcher (`notify`) that streams `fs.changed` events over `/ws/events` with low CPU overhead. |
| `basedpyright` | `>=1.40.2` | Fast, strict Python Language Server (LSP) providing type-aware autocomplete, hover signatures, Go to Definition, Find All References, and Rename Symbol. |
| `debugpy` | `>=1.8.22` | Microsoft's Debug Adapter Protocol (DAP) server for Python breakpoints, stepping, call stacks, variable inspection, and expression evaluation. |

**Backend Dev Dependencies (`[dependency-groups].dev`):**

| Package | Version Constraint | Why It Was Installed |
| :--- | :--- | :--- |
| `pytest` | `>=8.3.0` | Core test runner for backend API, LSP, DAP, Git, PTY, and plugin integration tests. |
| `pytest-asyncio` | `>=0.25.0` | Async test support (`asyncio_mode = "auto"`) for testing FastAPI lifespans and WebSockets. |
| `httpx` | `>=0.28.0` | Required by FastAPI/Starlette `TestClient` for in-process HTTP and WebSocket testing. |
| `ruff` | `>=0.11.0` | Ultra-fast Python linter and formatter used both in CI/dev and directly by PyForge's live inline lint squiggles & Format-on-Save. |

---

### 2. Frontend npm Packages (`frontend/package.json`)

Managed with **`pnpm`** (`type: "module"`).

| Package | Version | Why It Was Installed |
| :--- | :--- | :--- |
| `react`, `react-dom` | `^19.1.0` | Component UI framework for the Minimal Forge workbench. |
| `codemirror` | `^6.0.1` | Core CodeMirror 6 editor (`basicSetup`) chosen for its modular extension architecture and fast virtualized rendering. |
| `@codemirror/state`, `@codemirror/view` | `^6.5.2`, `^6.36.4` | Editor state management, compartments, keymaps, hover tooltips, gutter decorations, and custom themes. |
| `@codemirror/autocomplete`, `@codemirror/language` | `^6.20.4`, `^6.10.8` | Autocomplete popup UI and language/syntax infrastructure. |
| `@codemirror/lang-python`, `@codemirror/lang-json`, `@codemirror/lang-markdown` | `^6.1.6`, `^6.0.1`, `^6.3.2` | First-class syntax highlighting and folding for Python, JSON, and Markdown. |
| `@lezer/highlight` | `^1.2.1` | Syntax token highlighting tags used by the Minimal Forge Dark/Light CodeMirror themes. |
| `@xterm/xterm`, `@xterm/addon-fit` | `^6.0.0`, `^0.11.0` | Real terminal emulator widget and auto-resize addon connected to the Linux PTY WebSocket. |
| `lucide-react` | `^0.487.0` | Crisp, lightweight SVG icon set used across the Activity Rail, Explorer, Debugger, Git, and Status Bar. |
| `@tauri-apps/api`, `@tauri-apps/plugin-dialog` | `^2.12.5`, `^2.8.4` | Tauri v2 IPC bridge (`invoke`) and native OS folder-picker dialog when running as a desktop app. |

**Frontend Dev Dependencies:**

| Package | Version | Why It Was Installed |
| :--- | :--- | :--- |
| `typescript` | `^5.8.2` | Strict static type checking (`tsc -b --noEmit`). |
| `vite`, `@vitejs/plugin-react` | `^6.2.3`, `^4.3.4` | Fast dev server with `/api` and `/ws` proxy to `127.0.0.1:8765`, plus Rollup production bundler. |
| `tailwindcss`, `@tailwindcss/vite` | `^4.1.0` | Utility-first CSS styling with zero-runtime Vite integration. |
| `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom` | `^3.1.1`, `^26.0.0`, `^16.3.0`, `^6.6.3` | Fast unit and component test suite in a simulated DOM environment. |
| `@tauri-apps/cli` | `^2.12.6` | CLI (`pnpm tauri dev` / `pnpm tauri build`) to run and package the Tauri v2 desktop app. |

---

### 3. Desktop Shell Rust Crates (`src-tauri/Cargo.toml`)

Managed with **`cargo`** (`edition = "2021"`, `rust-version = "1.77.2"`).

| Crate | Version | Why It Was Installed |
| :--- | :--- | :--- |
| `tauri` | `2` | Tauri v2 native desktop runtime wrapping the WebKitGTK webview and managing app lifecycle (`RunEvent::Exit`). |
| `tauri-build` | `2` | Build script codegen for Tauri configuration, icons, and capabilities. |
| `tauri-plugin-dialog` | `2` | Native OS file/folder picker dialog exposed to the frontend. |
| `serde`, `serde_json` | `1` | Serialization for the `get_backend_connection` IPC command returning `{ baseUrl, token }` to the frontend. |
| `rand` | `0.8` | Cryptographic random 32-byte hex session token generated per desktop launch for backend auth. |

---

## Part II — Step-by-Step Build Chronicles

### Chapter 1: Walking Skeleton (`270ce41`)
*Goal: Prove the decoupled Python-backend + React/CodeMirror-UI architecture end to end.*
- **Backend (`backend/pyforge/`):**
  - Created FastAPI app (`main.py`) with `lifespan` startup/shutdown, `/api/health`, and Bearer/WebSocket token middleware.
  - Added `StateStore` (`db/store.py`) backed by SQLite for recent workspaces.
  - Built path-traversal-safe File System APIs (`readFile`, `writeFile` with `mtime` conflict guard, create/rename/delete, lazy directory tree) and `watchfiles` WebSocket broadcasting (`fs.changed` on `/ws/events`).
  - Built Python Environment Detector (`uv`, `.venv`, `poetry`, `conda`, system interpreters) and live Run / `pytest` runner streaming stdout/stderr over WebSocket.
- **Frontend (`frontend/src/`):**
  - Built Minimal Forge dark theme layout: Activity Rail, File Explorer sidebar, multi-tab CodeMirror 6 editor with dirty indicators and `Ctrl+S` save, Run Console bottom drawer, and Smart Python Environment Ribbon in the status bar.

### Chapter 2: Editor Productivity (`b584b63`, `5c1cd74`)
*Goal: Make daily code navigation, linting, and formatting fast.*
- **Ruff Integration:** Added `/api/ruff/check` and `/api/ruff/format` endpoints, live inline wavy lint squiggles (`ruffDiagnostics.ts`), hover rule tooltips, a Status Bar Problems popover (`ProblemsPopover.tsx`), and Format-on-Save.
- **Project-Wide Search (`Ctrl+Shift+F`):** Added `/api/search` powered by `ripgrep` (with pure-Python fallback), case-sensitive and regex toggles, and click-to-jump results (`SearchPanel.tsx`).
- **Command Forge (`Ctrl+P` / `Ctrl+Shift+P`):** Built fuzzy file finder and command palette (`CommandForge.tsx`).

### Chapter 3: Python Intelligence (`c884d68`, `511708f`)
*Goal: Upgrade from text editing to type-aware Python IDE intelligence.*
- **Backend (`lsp_manager.py`):** Implemented `LspManager` managing a `basedpyright-langserver` subprocess and bridging JSON-RPC 2.0 over `WS /ws/lsp/python`.
- **Frontend (`lspClient.ts`, `pythonLspExtension.ts`):**
  - Built `PythonLspClient` tracking open document versions (`didOpen`, `didChange`, `didClose`) and automatic re-sync on reconnect.
  - Wired `.`-triggered & explicit autocomplete (ranking public members above `_private` and `__dunder__`), Markdown hover type cards, and `F12` / `Ctrl+Click` Go to Definition (including jumping into `.venv` packages).

### Chapter 4: Integrated PTY Terminal (`af69ea7`)
*Goal: Provide a real interactive Linux shell inside PyForge.*
- **Backend:** Added Linux `pty` + `termios` + `fcntl` (`SIGWINCH`) terminal session manager over `WS /ws/terminal`, automatically activating the selected Python virtualenv after `~/.bashrc`.
- **Frontend (`PtyTerminal.tsx`, `BottomDrawer.tsx`):** Integrated `xterm.js` (`@xterm/xterm` + `@xterm/addon-fit`) in a persistent bottom drawer toggled with `` Ctrl+` ``.

### Chapter 5: Visual Python Debugger (`97fe031`)
*Goal: Full interactive debugging without leaving the editor.*
- **Backend (`dap_manager.py`):** Built a Debug Adapter Protocol (DAP) client driving `debugpy` using the active Environment Ribbon interpreter, exposing `/api/debug/*` and `WS /ws/debug/{session_id}`.
- **Frontend (`debugGutter.ts`, `DebugPanel.tsx`):** Added clickable gutter breakpoints (`F9`), amber paused execution-line highlight (`▶`), stepping controls (`F5` Continue, `F10` Step Over, `F11` Step Into, `Shift+F11` Step Out, `Shift+F5` Stop), Call Stack viewer, expandable Locals/Globals inspector, and Watch/Evaluate console.

### Chapter 6: Git Workbench (`a6c970a`)
*Goal: Source control, diff review, and branch switching built in.*
- **Backend:** Added Git service wrapping `git status`, `git diff`, `git add`/`reset`, `git commit`, `git log`, and `git checkout`/`checkout -b`.
- **Frontend (`GitPanel.tsx`, `DiffViewer.tsx`, `BranchSwitcher.tsx`):** Built Source Control sidebar (`Ctrl+Shift+G`) with changed-file badge, Unified Diff Viewer, per-file/bulk stage & unstage, commit composer, Recent Commits list, and status-bar Branch Switcher.

### Chapter 7: Python Plugin System & Live Scratchpad (`1d202cf`)
*Goal: Make PyForge extensible in pure Python and interactive for data/script exploration.*
- **Plugin System (`pyforge.plugin_sdk` v1.0, `plugin_service.py`):** Added `plugin.toml` manifest discovery for built-in (`plugins/`) and workspace-local (`.pyforge/plugins/`) plugins, SQLite-persisted enable/disable lifecycle, error isolation, and 3 reference plugins: `todo-scanner`, `sqlite-inspector`, and `python-metrics`.
- **Live Python Scratchpad (`ScratchpadPanel.tsx`):** Added a persistent Python kernel inheriting the active interpreter, `Shift+Enter` execution for selections or `# %%` cells, Kernel Vars inspector, and Reset Kernel.

### Chapter 8: CI, Settings, Session Restore & Docs (`246ade0`)
*Goal: Harden quality, persistence, bundle size, and documentation.*
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Automated backend `ruff` + `pytest` and frontend `typecheck` + `vitest` + `build` on every push/PR.
- **SQLite Settings & Session Restore:** Persisted user preferences (`Ctrl+,` `SettingsModal.tsx`: Dark/Light theme, font size, Format-on-Save, Auto-Save) and per-workspace open tabs, active tab, breakpoints, sidebar view, and bottom drawer state.
- **Vite Code-Splitting:** Configured `manualChunks` in `frontend/vite.config.ts` separating `vendor-react`, `vendor-codemirror-core`, `vendor-codemirror-langs`, `vendor-xterm`, and `vendor-icons`.
- **Core Documentation:** Authored `docs/user-guide.md`, `docs/plugin-development.md`, and updated `README.md`.

### Chapter 9: Tauri v2 Native Desktop Shell (`d0e22d6`, `2210c87`)
*Goal: Package PyForge as a native desktop application with a managed Python backend.*
- **Desktop Shell (`src-tauri/`):**
  - Created `Cargo.toml`, `build.rs`, `tauri.conf.json` (1400×900 window, Minimal Forge background, `.deb`/`.AppImage` targets), `capabilities/default.json`, and Minimal Forge flame icons.
  - Implemented `SidecarManager` (`sidecar.rs`) to pick a free `127.0.0.1` port, generate a 32-byte hex session token, locate `pyforge-backend` (bundled binary → `backend/.venv/bin/pyforge-backend` → `uv run`), poll `GET /api/health`, and terminate the backend cleanly on `RunEvent::Exit`.
- **Frontend Bridge (`tauriBridge.ts`, `WorkspaceModal.tsx`, `App.tsx`):** Added Tauri runtime detection, backend connection bootstrap, native folder picker button, and `Desktop v0.9.0` status bar indicator.
- **Verification:** Locked 417 crates in `src-tauri/Cargo.lock`, verified `cargo check`, `cargo test`, `cargo build`, and smoke-tested `pyforge-desktop` under `xvfb-run` (`GET /api/health` → `200 OK`).

### Chapter 10: Find All References & Rename Symbol (`72a8ce9`)
*Goal: Complete core Python LSP refactoring and navigation.*
- **Backend (`lsp_manager.py`):** Declared `references` and `rename` (`prepareSupport: true`) client capabilities in `initialize`.
- **LSP Client (`lspClient.ts`, `lspClient.test.ts`):** Added `references()`, `prepareRename()`, `rename()`, and `applyLspTextEdits()` (reverse-offset multi-edit applier with unit tests).
- **UI & Keymaps (`pythonLspExtension.ts`, `ReferencesPanel.tsx`, `RenameSymbolModal.tsx`, `BottomDrawer.tsx`, `App.tsx`):**
  - `Shift+F12` opens the Bottom Drawer **References** tab with grouped file/line matches and click-to-jump navigation.
  - `F2` validates via `prepareRename`, opens `RenameSymbolModal`, and applies `WorkspaceEdit` across open tabs and unopened workspace files.
  - Added both actions to Command Forge (`Ctrl+Shift+P`).

### Chapter 11: Project-Wide Search & Replace (`feat/project-search-replace`)
*Goal: Replace text or regex matches across all workspace files or individual files directly from the Search sidebar.*
- **No new packages required:** Reused Python's built-in `re` module and existing FastAPI/React/Lucide stack.
- **Backend (`schemas.py`, `search_service.py`, `api/search.py`, `tests/test_api.py`):**
  - Added `SearchReplaceRequest`, `SearchReplaceFileResult`, and `SearchReplaceResponse` schemas.
  - Implemented `SearchService.replace_all()` supporting case-sensitive/insensitive matching, literal and regex replacement, optional `paths` scoping (per-file or workspace-wide), and workspace path-traversal protection.
  - Added `POST /api/search/replace` endpoint with `422` invalid-regex and `400` path-escape handling, plus integration tests in `test_api.py`.
- **Frontend (`types.ts`, `api.ts`, `SearchPanel.tsx`, `App.tsx`):**
  - Added `pyforgeApi.replaceInWorkspace()`.
  - Updated `SearchPanel.tsx` with a collapsible Replace input row, **Replace All** workspace button, and per-file **Replace** action on each file group header.
  - Wired `onFilesReplaced` in `App.tsx` to reload modified open tabs from disk, sync them to `PythonLspClient`, and show a summary toast notification.

### Chapter 12: Split Editor Views (`feat/split-editor-views`)
*Goal: View and edit two files (or two sections of the same file) side-by-side or stacked.*
- **No new packages required:** Reused `lucide-react` (`Columns2`, `Rows2`) and `CodeEditor` sharing the same `tabs` buffer state.
- **Frontend (`frontend/src/App.tsx`):**
  - Added `splitLayout` (`"none" | "horizontal" | "vertical"`), `secondaryPath`, and `focusedPane` (`"primary" | "secondary"`).
  - Shared `tabs` state between panes so editing the same file in both panes stays synchronized in real time, and `handleSave(explicitPath)` / `handleContentChangeForPath(targetPath, nextContent)` target the exact pane's file.
  - Added **Split Editor Right** (`Columns2`) and **Split Editor Down** (`Rows2`) buttons to the editor tab bar, a secondary pane tab switcher with **Close Split** (`X`), and Command Forge entries (`Split Editor Right`, `Split Editor Down`, `Close Split Editor`).

### Chapter 13: Conditional Breakpoints, Logpoints & Debug Restart (`feat/debug-conditions-restart`)
*Goal: Complete Phase 5 Interactive Debugging with expression conditions, non-breaking logpoints, and 1-click/shortcut Debug Restart.*
- **No new packages required:** Built on existing `debugpy` DAP `SourceBreakpoint` (`condition`, `logMessage`) support and `lucide-react` (`RotateCcw`, `Pencil`).
- **Backend (`schemas.py`, `dap_manager.py`, `api/debug.py`):**
  - Added `DebugBreakpointSpec` (`line`, `condition`, `log_message`) and optional `breakpoint_specs` / `breakpoints` fields on `DebugStartRequest` and `DebugBreakpointsRequest` (preserving full backwards compatibility with `lines`).
  - Updated `DapSession.set_breakpoints()` to forward `condition` and `logMessage` to `debugpy`.
- **Frontend (`types.ts`, `api.ts`, `DebugPanel.tsx`, `App.tsx`):**
  - Added `breakpointMetaByPath` state and `handleUpdateBreakpointMeta` syncing live conditions/logpoints to active debug sessions.
  - Added inline condition/logpoint editor per breakpoint in `DebugPanel.tsx` with amber (`if ...`) and sky (`log`) badges.
  - Added **Restart Debugging (`Ctrl+Shift+F5`)** button in `DebugPanel.tsx`, global keyboard shortcut, and Command Forge command.

### Chapter 14: Multi-Language LSP Configuration UI (`feat/multi-lang-lsp-config`)
*Goal: Allow users to configure, enable/disable, and run custom Language Servers beyond Python (TypeScript, Rust, Go, C/C++, or any custom LSP).*
- **No new packages required:** Reused SQLite `StateStore`, `LspManager` subprocess/JSON-RPC bridge, and `SettingsModal.tsx`.
- **Backend (`schemas.py`, `db/store.py`, `lsp_manager.py`, `api/lsp.py`, `api/deps.py`):**
  - Added `LspServerConfig`, `LspServerStatusInfo`, `LspServersResponse`, and `LspServersUpdateRequest` schemas.
  - Added `lsp_servers` SQLite table in `StateStore` with default presets (`python`, `typescript`, `rust`, `go`, `cpp`).
  - Generalized `LspManager` to resolve and spawn any enabled configured language server (`shutil.which` + `_find_basedpyright` for Python) and added `GET /api/lsp/servers` and `PUT /api/lsp/servers`.
- **Frontend (`types.ts`, `api.ts`, `lspClient.ts`, `CodeEditor.tsx`, `SettingsModal.tsx`, `App.tsx`):**
  - Generalized `PythonLspClient` with a `language` parameter connecting to `/ws/lsp/{language}`.
  - Updated `CodeEditor.tsx` and `App.tsx` to match open file extensions against enabled & installed LSP servers and lazily connect their WebSocket clients.
  - Added a **Language Servers (LSP)** management section in `SettingsModal.tsx` (`Ctrl+,`) with live `Running` / `Installed` / `Not found` badges, enable/disable toggles, custom server form, and delete button for custom entries.

### Chapter 15: Cross-Platform Sidecar Packaging (`feat/sidecar-packaging`)
*Goal: Package the Python FastAPI Core Engine into a standalone sidecar binary and wire it into Tauri v2's installer bundle.*
- **Packaging Tooling (`pyinstaller` via `uv --with pyinstaller`):** Used `uv run --directory backend --with pyinstaller` in `scripts/build-sidecar.sh` so release builds don't bloat normal dev `.venv` dependencies.
- **Backend (`backend/pyforge/main.py`, `backend/pyforge_sidecar.py`):**
  - Updated `run_cli()` to pass the `app` ASGI instance directly (instead of the `"pyforge.main:app"` import string) and disable `reload` when running frozen under PyInstaller (`getattr(sys, "frozen", False)`).
  - Added `backend/pyforge_sidecar.py` as the PyInstaller entry point.
- **Tauri & Build Scripts (`src-tauri/tauri.bundle.conf.json`, `src-tauri/src/sidecar.rs`, `scripts/build-sidecar.sh`, `scripts/build-desktop.sh`, `.gitignore`):**
  - Added `scripts/build-sidecar.sh` to detect the Rust host triple via `rustc -vV`, build `--onefile` `pyforge-backend`, and copy it to `src-tauri/binaries/pyforge-backend-<target-triple>`.
  - Added `src-tauri/tauri.bundle.conf.json` (`bundle.externalBin`) and `scripts/build-desktop.sh` to build `.deb` / `.AppImage` installers with the bundled sidecar.
  - Updated `src-tauri/src/sidecar.rs` to check `pyforge-backend.exe` on Windows and added unit tests for `find_free_port` and `generate_session_token`.

### Chapter 16: Performance & Stability Audit (`feat/perf-stability-audit`)
*Goal: Benchmark startup, stress-test large repositories and files, and eliminate unbounded memory/session/FD growth across backend and frontend.*
- **No new packages required:** Used Python `collections.deque`, SQLite `WAL` mode, `scripts/bench_perf.py`, and `pytest` / `vitest`.
- **Backend Hardening (`db/store.py`, `run_service.py`, `dap_manager.py`, `pty_service.py`, `lsp_manager.py`):**
  - Enabled SQLite `PRAGMA journal_mode=WAL`, `PRAGMA synchronous=NORMAL`, and `PRAGMA busy_timeout=5000` in `StateStore` (cutting fresh SQLite init from ~34ms to ~14ms).
  - Bounded `RunService` (`MAX_RUN_HISTORY=2000`, `MAX_RUN_SESSIONS=20`, bounded subscriber queues `maxsize=512`), `DapManager` (`MAX_DAP_HISTORY=2000`, `MAX_DAP_SESSIONS=20`), `PtyService` (`MAX_PTY_SESSIONS=20`, awaiting `wait_task` cancellation on `close()`), and cleared `LspSession._subscribers` on `stop()`.
- **Benchmarks & Stress Tests (`scripts/bench_perf.py`, `backend/tests/test_perf_stability.py`):**
  - Added automated benchmarks & pytest checks covering `AppState` startup, 5,000-file indexing & search in `SearchService`, 50,000+ line `.py` read/write & Ruff check/format, `EventHub` bounded queues, `PtyService` OS FD closure, and `RunService` history/session bounds.
- **Frontend Hardening (`CodeEditor.tsx`, `lspClient.ts`, `App.tsx`):**
  - Added `lastSyncedValueRef` in `CodeEditor.tsx` to avoid O(N) `doc.toString()` allocations on every keystroke for large files, and removed the redundant `filePath` language reconfigure effect.
  - Hardened `PythonLspClient.disconnect()` (`ws.onmessage = null`) and `sendRequest()` (`try/catch` cleanup on synchronous `ws.send()` failure), and used `this.language` on document reopen.
  - Added `MAX_RUN_CHUNKS = 2000` ring-buffer cap in `App.tsx` `appendChunk()`, and cleaned up `diagnosticsByPath` and multi-language LSP documents on tab close.

### Chapter 17: Auto-Update & Opt-In Crash Reporting (`feat/updates-crash-reporting`)
*Goal: Complete Phase 8 with privacy-first opt-in local crash logging and non-intrusive GitHub Releases update checks.*
- **No new packages required:** Used Python's `urllib.request`, `traceback`, `UserSettings` in SQLite, and React `ErrorBoundary`.
- **Backend (`schemas.py`, `services/diagnostics_service.py`, `api/diagnostics.py`, `api/deps.py`, `main.py`, `tests/test_diagnostics.py`):**
  - Extended `UserSettings` with `crash_reporting_enabled: bool = False` (strictly opt-in) and `auto_check_updates: bool = True`.
  - Implemented `CrashLogService` writing bounded JSONL entries (`MAX_CRASH_ENTRIES = 100`) to `data_dir/crashes.jsonl`, plus a global FastAPI exception handler in `main.py`.
  - Implemented `UpdateCheckService` querying GitHub Releases (`DilshadGit/PyForge`) with a 15-minute in-memory cache and graceful offline fallback.
  - Added `/api/diagnostics/crashes` (`GET`, `POST`, `DELETE`) and `/api/updates/check` (`GET`).
- **Frontend (`types.ts`, `api.ts`, `ErrorBoundary.tsx`, `main.tsx`, `SettingsModal.tsx`, `App.tsx`):**
  - Wrapped `<App />` in `ErrorBoundary` with **Copy Details** and **Reload PyForge** recovery UI.
  - Added global `window` `error` and `unhandledrejection` listeners when opt-in crash reporting is enabled.
  - Added startup update check, a status-bar `Update vX.Y.Z` pill when a newer release is available, and an **Updates & Crash Reporting** section in `SettingsModal.tsx` with **Check Now**, **View Logs**, and **Clear** controls.

### Chapter 18: v1.0.0 Desktop Release & Installer Verification (`v1.0.0`)
*Goal: Bump all monorepo package versions to `1.0.0`, fix `build-desktop.sh` working-directory resolution, build the standalone `.deb` and `.AppImage` installers, and smoke-test the bundled sidecar.*
- **Version Alignment (`1.0.0`):** Updated `backend/pyforge/__init__.py`, `backend/pyproject.toml`, `frontend/package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json` to `1.0.0`.
- **Build Script Fix (`scripts/build-desktop.sh`):** Invoked `tauri build --ignore-version-mismatches` from the repository root (`$ROOT_DIR`) so `tauri-cli` locates `src-tauri/tauri.conf.json` reliably regardless of caller working directory.
- **Built & Verified Artifacts:**
  - `src-tauri/binaries/pyforge-backend-x86_64-unknown-linux-gnu`: PyInstaller `--onefile` sidecar smoke-tested on `GET /api/health` → `200 OK` (`{"status":"ok","version":"1.0.0","workspace":null}`).
  - `src-tauri/target/release/bundle/deb/PyForge_1.0.0_amd64.deb` (`33M`): Verified `Version: 1.0.0` and bundled `/usr/bin/pyforge-backend` + `/usr/bin/pyforge-desktop` via `dpkg -I` / `dpkg -c`.
  - `src-tauri/target/release/bundle/appimage/PyForge_1.0.0_amd64.AppImage` (`110M`): Built cleanly with `linuxdeploy`.

### Chapter 19: Structured `pytest` Test Explorer (`v1.1`)
*Goal: Discover pytest tests, display pass/fail/skip outcomes in a grouped sidebar tree, and jump directly to failing traceback lines.*
- **No new packages required:** Used `pytest --collect-only -q`, `pytest --junitxml=...`, Python's stdlib `ast` and `xml.etree.ElementTree`, and `lucide-react`.
- **Backend (`schemas.py`, `services/test_explorer_service.py`, `api/tests_runner.py`, `api/deps.py`, `main.py`, `tests/test_explorer.py`):**
  - Added `PytestTestCase`, `PytestDiscoverResponse`, `PytestRunRequest`, and `PytestRunResponse` schemas, and updated `WorkspaceSessionState.sidebar_view` to include `"tests"`.
  - Implemented `TestExplorerService.discover()` (parsing `pytest --collect-only -q` + AST test line numbers) and `TestExplorerService.run_tests()` (parsing `--junitxml` outcomes, durations, failure messages, and workspace-relative `traceback_file` / `traceback_line`).
  - Added `GET /api/tests/discover` and `POST /api/tests/run` endpoints with integration tests in `backend/tests/test_explorer.py`.
- **Frontend (`types.ts`, `api.ts`, `features/tests/TestExplorerPanel.tsx`, `App.tsx`):**
  - Added `TestExplorerPanel` with file-grouped collapsible test trees, **Discover**, **Run All**, per-file **Run**, per-test **Run**, pass/fail/skip summary bar, and click-to-jump to failing traceback lines.
  - Added the **Test Explorer** (`FlaskConical`) tab to the Activity Rail in `App.tsx` with a failure indicator dot.

### Chapter 20: Saved Run Configurations & `.env` Loader (`v1.1`)
*Goal: Save named per-workspace run profiles with custom CLI arguments, working directories, and `.env` environment injection.*
- **No new packages required:** Used a pure-Python `.env` parser (`env_loader.py`), SQLite (`StateStore`), and existing React/Lucide UI.
- **Backend (`schemas.py`, `db/store.py`, `services/env_loader.py`, `services/run_service.py`, `services/dap_manager.py`, `api/runner.py`, `tests/test_run_configs.py`):**
  - Added `RunConfig`, `RunConfigUpsertRequest`, `RunConfigsResponse`, and `env_file` support on `RunStartRequest` and `DebugStartRequest`.
  - Added `run_configs` SQLite table and CRUD methods in `StateStore`.
  - Implemented `parse_dotenv()` and `load_workspace_env()` with workspace path-traversal protection, injecting `.env` variables into `RunService` and `DapManager` (`debugpy` `launch_args["env"]`).
  - Added `GET /api/run/configs`, `POST`/`PUT /api/run/configs`, and `DELETE /api/run/configs/{config_id}`, verified in `backend/tests/test_run_configs.py`.
- **Frontend (`types.ts`, `api.ts`, `features/runner/RunConfigModal.tsx`, `App.tsx`):**
  - Built `RunConfigModal` for creating, editing, deleting, and running saved profiles.
  - Added a Run Configuration `<select>` dropdown and editor button next to the **Run** button in the top bar, plus a Command Forge entry.

### Chapter 21: Git Pull/Push & Hunk Staging (`feat/git-pull-push-hunks`)
*Goal: Complete daily Git workflows in PyForge with remote Pull/Push and per-hunk staging/unstaging.*
- **No new packages required:** Reused `git pull`, `git push`, `git apply --cached`, and `lucide-react` (`ArrowDownToLine`, `ArrowUpFromLine`).
- **Backend (`schemas.py`, `services/git_service.py`, `api/git.py`, `tests/test_git_sync_hunks.py`):**
  - Added `GitSyncResponse` and `GitStageHunkRequest` schemas.
  - Implemented `GitService.pull()`, `GitService.push()`, and `GitService.stage_hunk()` (using `_run_with_stdin` to pipe unified hunk patches into `git apply --cached`).
  - Added `POST /api/git/pull`, `POST /api/git/push`, and `POST /api/git/stage-hunk` endpoints with integration tests against a bare remote repository and multi-hunk diffs.
- **Frontend (`types.ts`, `api.ts`, `GitPanel.tsx`, `DiffViewer.tsx`, `App.tsx`):**
  - Added **Pull** and **Push** buttons with ahead/behind counts in the Source Control header (`GitPanel.tsx`).
  - Updated `parseUnifiedDiff()` in `DiffViewer.tsx` to build per-hunk patches and render **Stage Hunk** / **Unstage Hunk** buttons on `@@ ... @@` hunk headers.

### Chapter 22: TOML / YAML / JS / TS Syntax Highlighting (`feat/editor-extra-langs`)
*Goal: Expand CodeMirror 6 syntax highlighting beyond Python/JSON/Markdown to cover `pyproject.toml`, YAML configs, and JavaScript/TypeScript files.*
- **Packages Added (`frontend/package.json`):** `@codemirror/lang-javascript` (`^6.2.5`), `@codemirror/lang-yaml` (`^6.1.3`), and `@codemirror/legacy-modes` (`^6.5.5`).
- **Frontend (`CodeEditor.tsx`, `App.tsx`, `vite.config.ts`):**
  - Extended `languageForPath()` in `CodeEditor.tsx` with `StreamLanguage.define(toml)` for `.toml`, `yaml()` for `.yaml`/`.yml`, and `javascript({ typescript, jsx })` for `.js`/`.jsx`/`.mjs`/`.cjs`/`.ts`/`.tsx`/`.mts`/`.cts`.
  - Updated `languageLabel()` in `App.tsx` for status-bar language display and added `@codemirror/legacy-modes` + `@lezer/yaml` to `vendor-codemirror-langs` in `vite.config.ts`.

### Chapter 23: Inline Git Blame & Side-by-Side Diff (`feat/git-blame-diff`)
*Goal: Surface per-line Git commit blame inline on the active editor line and add a Side-by-Side comparison mode to DiffViewer.*
- **No new packages required:** Used `git blame --line-porcelain`, CodeMirror 6 `StateField` + `WidgetType`, and CSS Grid in `DiffViewer.tsx`.
- **Backend (`schemas.py`, `services/git_service.py`, `api/git.py`, `tests/test_git_sync_hunks.py`):**
  - Added `GitBlameLine` and `GitBlameResponse` schemas.
  - Implemented `GitService.blame()` parsing `git blame --line-porcelain` (including uncommitted `00000000` working-tree lines) and exposed `GET /api/git/blame`.
- **Frontend (`types.ts`, `api.ts`, `editor/gitBlame.ts`, `CodeEditor.tsx`, `DiffViewer.tsx`, `App.tsx`):**
  - Built `gitBlameExtension` (`gitBlame.ts`) rendering a subtle inline `author · relativeTime · summary` widget at the end of the active cursor line.
  - Added `buildSideBySideRows()` and a **Unified / Side-by-Side** toggle button (`Columns2`) to `DiffViewer.tsx` with per-hunk staging preserved in both modes.

### Chapter 24: Environment Package Viewer & Installer (`feat/env-packages`)
*Goal: Inspect and install Python packages in the active interpreter directly from the Status Bar Environment Ribbon.*
- **No new packages required:** Used Python's stdlib `importlib.metadata` (works even in `pip`-less `uv` venvs), `pip`/`uv pip`, and `lucide-react` (`Package`, `RefreshCw`).
- **Backend (`schemas.py`, `services/env_service.py`, `api/envs.py`, `tests/test_env_packages.py`):**
  - Added `EnvPackageInfo`, `EnvPackagesResponse`, `EnvPackageInstallRequest`, and `EnvPackageInstallResponse` schemas.
  - Implemented `EnvironmentService.list_packages()` and `install_package()` with PEP 508 specifier validation (blocking flag injection) and `uv pip install --python` fallback.
  - Added `GET /api/envs/packages` and `POST /api/envs/install` endpoints with integration tests in `backend/tests/test_env_packages.py`.
- **Frontend (`types.ts`, `api.ts`, `EnvRibbon.tsx`, `App.tsx`):**
  - Added **Interpreters / Packages** tabs to `EnvRibbon.tsx` with live package filtering, version display, refresh button, and `pip install` input.

### Chapter 25: Preset Keymaps (Default / VS Code / PyCharm / Vim) (`feat/keymaps`)
*Goal: Support switchable editor keybindings in Settings (`Ctrl+,`) backed by SQLite.*
- **Packages Added (`frontend/package.json`):** `@replit/codemirror-vim` (`^6.4.0`).
- **Backend (`schemas.py`):** Extended `UserSettings` with `keymap_preset: Literal["default", "vscode", "pycharm", "vim"] = "default"`.
- **Frontend (`types.ts`, `editor/keymaps.ts`, `CodeEditor.tsx`, `SettingsModal.tsx`, `App.tsx`):**
  - Implemented `keymapForPreset()` in `editor/keymaps.ts` with `vim()`, VS Code (`Ctrl+/` comment, `Ctrl+Shift+K` delete line, `Alt+Up/Down` move line, `Ctrl+D` select next occurrence), and PyCharm (`Ctrl+/` comment, `Ctrl+D` duplicate line, `Ctrl+Y` delete line, `Shift+Alt+Up/Down` move line).
  - Wired `keymapCompartmentRef` in `CodeEditor.tsx` for live reconfiguration and added the **Editor Keymap Preset** selector to `SettingsModal.tsx`.

### Chapter 26: Plugin Archive/URL Installer & Status-Bar Widgets (`feat/plugin-installer-widgets`)
*Goal: Install/uninstall workspace plugins from `.zip` archives or URLs and let plugins render live Status Bar badges.*
- **No new packages required:** Used Python's stdlib `zipfile`, `urllib.request`, `tomllib`, and `lucide-react` (`Download`, `Trash2`).
- **Backend (`plugin_sdk.py`, `schemas.py`, `services/plugin_service.py`, `api/plugins.py`, `tests/test_plugin_installer.py`):**
  - Added `PluginStatusWidget` to `pyforge.plugin_sdk` so plugins can implement an optional `get_status_widget(ctx)` hook.
  - Implemented `PluginService.install_from_archive()` (with zip-slip path-traversal protection), `uninstall_workspace_plugin()` (protecting built-in plugins), and `collect_status_widgets()`.
  - Added `POST /api/plugins/install`, `DELETE /api/plugins/{plugin_id}`, and `GET /api/plugins/widgets`, verified in `backend/tests/test_plugin_installer.py`.
- **Frontend (`types.ts`, `api.ts`, `PluginsPanel.tsx`, `App.tsx`):**
  - Added an **Install Workspace Plugin (.zip / URL)** form and per-plugin **Uninstall** button in `PluginsPanel.tsx`.
  - Rendered active plugin status widgets in the Status Bar in `App.tsx`.

### Chapter 27: HTML & CSS Syntax Highlighting (`feat/html-css-langs`)
*Goal: Complete CodeMirror 6 web language support alongside Python, JSON, Markdown, TOML, YAML, JS, and TS.*
- **Packages Added (`frontend/package.json`):** `@codemirror/lang-html` (`^6.4.12`) and `@codemirror/lang-css` (`^6.3.1`).
- **Frontend (`CodeEditor.tsx`, `App.tsx`):** Added `html()` for `.html`/`.htm` and `css()` for `.css` in `languageForPath()` and `languageLabel()`.

### Chapter 28: Plugin Editor Lifecycle Hooks & Custom Themes (`feat/plugin-hooks-themes`)
*Goal: Complete `pyforge.plugin_sdk` extensibility with `on_file_open` / `on_file_save` lifecycle hooks and plugin-contributed themes.*
- **No new packages required:** Reused `PluginService`, `UserSettings`, and `SettingsModal.tsx`.
- **Backend (`plugin_sdk.py`, `schemas.py`, `services/plugin_service.py`, `api/plugins.py`, `tests/test_plugin_installer.py`):**
  - Added `PluginTheme` to `pyforge.plugin_sdk` and relaxed `UserSettings.theme` to `str`.
  - Implemented `PluginService.list_themes()` (`get_themes()`) and `dispatch_lifecycle_event()` (`on_file_open` / `on_file_save` with 2s timeout and error isolation).
  - Added `GET /api/plugins/themes` and `POST /api/plugins/events` with integration tests.
- **Frontend (`types.ts`, `api.ts`, `SettingsModal.tsx`, `App.tsx`, `App.test.tsx`):**
  - Listed plugin themes in `SettingsModal.tsx` and dispatched `file_open` / `file_save` lifecycle hooks from `App.tsx`.

### Chapter 29: Cross-Platform Windows `pywinpty` Terminal (`feat/windows-pywinpty`)
*Goal: Support PyForge's integrated terminal on Windows using `pywinpty` alongside Linux/macOS `pty`.*
- **Packages Added (`backend/pyproject.toml`, `backend/uv.lock`):** `pywinpty>=2.0.14; sys_platform == 'win32'`.
- **Backend (`services/pty_service.py`, `tests/test_pty_cross_platform.py`):**
  - Guarded POSIX-only imports (`fcntl`, `pty`, `termios`) behind `sys.platform != "win32"`.
  - Implemented `_start_windows()` (spawning `powershell.exe` / `COMSPEC` via `winpty.PtyProcess.spawn` with active `.venv` `PATH` and `VIRTUAL_ENV`), `_win_read_loop()`, and Windows `write()`, `resize()`, and `close()` paths.
  - Added mocked cross-platform unit tests in `backend/tests/test_pty_cross_platform.py`.

### Chapter 30: `v1.3.0` Docs Refresh & Automated Cross-Platform Release Workflow (`chore/release-v1.3.0`)
*Goal: Bring user documentation up to date with `v1.3.0` and automate multi-OS installer releases on GitHub.*
- **Documentation (`README.md`, `docs/user-guide.md`):** Documented Test Explorer, Run Configs + `.env`, Git Pull/Push/Hunks/Blame/Side-by-Side Diff, Env Package Viewer, Preset Keymaps, Plugin Installer/Widgets/Hooks/Themes, 9-language highlighting, and Windows `pywinpty` support.
- **Release Automation (`.github/workflows/release.yml`):** Added a `v*` tag-triggered GitHub Actions matrix (`ubuntu-latest`, `windows-latest`, `macos-latest`) building the PyInstaller sidecar + Tauri v2 installers via `tauri-apps/tauri-action@v0` into a draft GitHub Release.
- **Version Alignment (`1.3.0`):** Bumped `backend/pyforge/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `frontend/package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json` to `1.3.0`.

### Chapter 31: Ruff Auto-Fix & Linux Desktop Rendering Fix (`feat/ruff-autofix`)
*Goal: Fix WebKitGTK/Vite production blank-screen rendering on Linux and let users auto-fix Ruff lint issues with one click.*
- **Desktop & Frontend Build Fixes (`src-tauri/src/main.rs`, `frontend/vite.config.ts`):**
  - Set `WEBKIT_DISABLE_DMABUF_RENDERER=1` before `pyforge_desktop_lib::run()` on Linux to prevent WebKitGTK DMA-BUF blank windows.
  - Updated `manualChunks` in `vite.config.ts` to keep `@replit/codemirror-vim`, `style-mod`, `w3c-keyname`, `crelt`, and `@marijn/*` inside `vendor-codemirror-core`, eliminating the circular chunk dependency that broke JavaScriptCore in production builds.
- **Backend (`schemas.py`, `services/ruff_service.py`, `api/ruff.py`, `tests/test_api.py`):**
  - Added `RuffFixRequest`/`RuffFixResponse`, shared `_run_ruff()` helper, `RuffService.fix_code()` (`ruff check --fix --stdin-filename ... -`), and `POST /api/ruff/fix`.
- **Frontend (`types.ts`, `api.ts`, `ProblemsPopover.tsx`, `App.tsx`):**
  - Added `pyforgeApi.ruffFix()`, **Fix All (`N`)** button in `ProblemsPopover.tsx`, and Command Forge action in `App.tsx`.

### Chapter 32: In-App 1-Click Desktop Upgrade (`feat/in-app-updater`)
*Goal: Enable signed in-app desktop upgrades directly from GitHub Releases.*
- **Tauri Shell (`src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `capabilities/default.json`, `tauri.conf.json`):**
  - Registered `tauri-plugin-updater` and `tauri-plugin-process`, enabled `updater:default` and `process:allow-restart` permissions, and configured `createUpdaterArtifacts: true` + `plugins.updater` (`pubkey` + `latest.json` endpoint).
- **Release Signing (`.github/workflows/release.yml`):** Passed `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` to `tauri-apps/tauri-action@v0`.
- **Frontend (`package.json`, `tauriBridge.ts`, `SettingsModal.tsx`, `App.tsx`):**
  - Added `installTauriUpdate()` with download progress tracking and `.deb`/browser fallback, plus **Upgrade & Restart** in `SettingsModal.tsx`.

### Chapter 33: New Python Project Wizard (`feat/new-project-wizard`)
*Goal: Let users scaffold complete Python projects with virtualenvs, frameworks, docs, and Git/GitHub in one step.*
- **Backend (`schemas.py`, `services/project_scaffold_service.py`, `api/deps.py`, `api/workspace.py`, `tests/test_api.py`):**
  - Built `ProjectScaffoldService` with 6 templates (`python`, `fastapi`, `flask`, `django`, `typer`, `datascience`), automatic `.venv` creation, `pip install --upgrade pip`, framework package installation, `README.md`/`.gitignore`/`pyproject.toml` generation, and `git init` / `gh repo create`.
  - Exposed `GET /api/workspace/templates` and `POST /api/workspace/create` (auto-opening the new workspace).
- **Frontend (`types.ts`, `api.ts`, `NewProjectModal.tsx`, `App.tsx`):**
  - Created `NewProjectModal.tsx` with native folder picking, framework cards, environment/Git toggles, and wired it to the Welcome screen and Command Forge.

### Chapter 34: Python Packages Browser (`feat/packages-browser`)
*Goal: Provide a dedicated Activity Rail view to browse, install, upgrade, and uninstall Python libraries.*
- **Backend (`schemas.py`, `services/env_service.py`, `api/envs.py`, `tests/test_env_packages.py`):**
  - Added `CatalogPackageInfo`, `_POPULAR_PACKAGES`, `list_catalog()`, shared `_run_pip_action()`, `upgrade_package()`, and `uninstall_package()`.
  - Exposed `GET /api/envs/catalog`, `POST /api/envs/upgrade`, and `POST /api/envs/uninstall`.
- **Frontend (`types.ts`, `api.ts`, `PackagesPanel.tsx`, `App.tsx`):**
  - Added `PackagesPanel.tsx` with **Library** & **Installed** tabs, search filter, custom `pip install`, and 1-click Install / Upgrade / Uninstall buttons in the Activity Rail.

### Chapter 35: Direct Upgrade Button & Run Error Alert Banners (`feat/upgrade-button-alerts`)
*Goal: Surface 1-click upgrades directly in the status bar and highlight failed Python runs with actionable error banners.*
- **Frontend (`App.tsx`, `RunConsole.tsx`, `BottomDrawer.tsx`):**
  - Wired the status-bar `Upgrade to vX.Y.Z` button directly to `handleInstallUpdate()` with live percentage progress, and added **Check for Updates** / **Upgrade & Restart PyForge** to Command Forge.
  - Added `extractRunErrorSummary()` and `RunErrorAlert` in `RunConsole.tsx` (rendered in both `RunConsole` and `BottomDrawer`) to display non-zero exit codes, Python error headlines, and `ModuleNotFoundError` package hints.

### Chapter 36: Markdown & Python Spell Check (`feat/spell-check`)
*Goal: Catch typos in Markdown docs and Python comments/docstrings without flagging code identifiers.*
- **Frontend (`editor/spellCheck.ts`, `editor/spellCheck.test.ts`, `index.css`, `CodeEditor.tsx`, `App.tsx`):**
  - Built a CodeMirror 6 `ViewPlugin` + `hoverTooltip` extension with English + Python vocabulary, inflection stemming, common typo suggestions (`Use "..."`), and a persistent **Ignore** list (`localStorage`).
  - Scoped `.md`/`.mdx`/`.txt` checks to prose (skipping fenced code blocks, inline code, and URLs) and `.py`/`.pyi` checks via `syntaxTree` to comments and multi-word strings/docstrings.
  - Added `.cm-forge-spell` styling, `Compartment` toggle in `CodeEditor.tsx`, **Spell Check: Enable / Disable** in Command Forge, and unit tests in `spellCheck.test.ts`.

### Chapter 37: `v1.4.0` Release Preparation (`chore/release-v1.4.0`)
*Goal: Align all package versions to `1.4.0`, refresh `README.md`, and verify the full cross-stack test suite before tagging.*
- **Version Alignment (`1.4.0`):** Bumped `backend/pyforge/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `frontend/package.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json` to `1.4.0`.
- **Build Polish (`frontend/vite.config.ts`):** Set `build.chunkSizeWarningLimit: 700` to silence the >500 kB notice on `vendor-codemirror-core` while keeping CodeMirror + Vim together safely.
- **Documentation:** Updated `README.md` (`v1.4.0` features), `docs/build-log.md`, and `docs/building-pyforge.md`.

### Chapter 38: Markdown Live Preview (`feat/markdown-preview`)
*Goal: Provide a side-by-side rendered Markdown preview for studying `README.md` and `docs/*.md` inside PyForge.*
- **Frontend (`editor/MarkdownPreview.tsx`, `editor/MarkdownPreview.test.tsx`, `App.tsx`):**
  - Built an XSS-safe React Markdown renderer supporting headings, fenced code blocks, tables, task lists, blockquotes, inline formatting, and clickable relative `.md` links that open inside PyForge.
  - Wired `Ctrl+Shift+V`, a **Preview** button in the editor tab bar for `.md`/`.mdx` files, and a Command Forge action in `App.tsx`, with Vitest coverage in `MarkdownPreview.test.tsx`.

### Chapter 39: Breadcrumbs, Go-to-Line, Workspace Ruff Fix, `requirements.txt` Export & AI Explainer (`v1.5.0`)
*Goal: Complete the `v1.5.0` productivity suite across navigation, workspace linting, dependency export, and AI-assisted error explanation.*
- **Frontend Navigation (`editor/EditorBreadcrumbs.tsx`, `editor/EditorBreadcrumbs.test.ts`, `App.tsx`):**
  - Built `EditorBreadcrumbs` with `extractPythonSymbolTrail()` (showing file path + active `class`/`def` chain) and `Ctrl+G` Go-to-Line modal.
- **Workspace Ruff & `requirements.txt` (`schemas.py`, `services/ruff_service.py`, `api/ruff.py`, `services/env_service.py`, `api/envs.py`, `PackagesPanel.tsx`):**
  - Added `POST /api/ruff/workspace-check`, `POST /api/ruff/workspace-fix`, and `POST /api/envs/export-requirements` with Command Forge actions and an **Export `requirements.txt`** button in `PackagesPanel.tsx`.
- **AI Traceback Explainer (`services/ai_service.py`, `api/ai.py`, `main.py`, `RunConsole.tsx`, `BottomDrawer.tsx`, `AiExplainModal.tsx`, `tests/test_v15_features.py`):**
  - Added `POST /api/ai/explain` supporting local Ollama (`http://127.0.0.1:11434`) and OpenAI-compatible endpoints, plus an **Explain (AI)** button in `RunErrorAlert` and `AiExplainModal.tsx`.

### Chapter 40: `v1.5.0` Release Preparation (`chore/release-v1.5.0`)
*Goal: Align all package versions to `1.5.0`, refresh `README.md`, and verify the full cross-stack test suite before tagging.*
- **Version Alignment (`1.5.0`):** Bumped `backend/pyforge/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `frontend/package.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json` to `1.5.0`.
- **Documentation:** Updated `README.md` (`v1.5.0` features), `docs/build-log.md`, and `docs/building-pyforge.md`.

### Chapter 41: SQLite Database Viewer, HTTP API Tester & Pytest Coverage (`feat/v1.6-web-db-coverage`)
*Goal: Add built-in Python + web workflow tools for inspecting SQLite databases, testing HTTP APIs, and viewing pytest line coverage.*
- **SQLite Database Viewer (`services/db_service.py`, `api/db.py`, `features/db/DatabasePanel.tsx`):**
  - Added read-only SQLite scanning (`GET /api/db/files`), table/column inspection (`GET /api/db/tables`), and safe `SELECT`/`PRAGMA`/`EXPLAIN` execution (`POST /api/db/query`) rendered in `BottomDrawer.tsx`.
- **HTTP API Tester (`services/http_client_service.py`, `api/http_client.py`, `features/http/HttpTesterPanel.tsx`):**
  - Added `POST /api/http/request` and the **API Tester** tab in `BottomDrawer.tsx` for testing local FastAPI/Flask/Django endpoints with status codes, latency, and JSON formatting.
- **Pytest Coverage View (`services/test_explorer_service.py`, `api/tests_runner.py`, `TestExplorerPanel.tsx`, `tests/test_v16_features.py`):**
  - Added zero-dependency line coverage (`POST /api/tests/coverage` using Python's built-in `trace` + `dis.findlinestarts`) and per-file coverage bars + jump-to-missing-line in `TestExplorerPanel.tsx`.

### Chapter 42: `v1.6.0` Release Preparation (`chore/release-v1.6.0`)
*Goal: Align all package versions to `1.6.0`, refresh `README.md`, and verify the full cross-stack test suite before tagging.*
- **Version Alignment (`1.6.0`):** Bumped `backend/pyforge/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `frontend/package.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json` to `1.6.0`.
- **Documentation:** Updated `README.md` (`v1.6.0` features), `docs/build-log.md`, and `docs/building-pyforge.md`.

### Chapter 43: Coverage Gutter, Docker / Compose Panel & Inline Ruff Quick-Fix (`feat/v1.7-coverage-docker-quickfix`)
*Goal: Highlight uncovered lines directly in the editor, manage Docker containers & Compose stacks in-IDE, and offer 1-click inline Ruff fixes.*
- **Coverage Gutter & Inline Quick-Fix (`editor/coverageGutter.ts`, `editor/ruffDiagnostics.ts`, `CodeEditor.tsx`, `index.css`):**
  - Added `setCoverageMissingLinesEffect` + `.cm-forge-cov-missing` line highlights for uncovered Python lines after `pytest` coverage runs.
  - Added `createRuffDiagnosticsExtension(onQuickFix)` rendering a `💡 Quick Fix` button inside hover tooltips for fixable Ruff issues.
- **Docker / Compose Panel (`services/docker_service.py`, `api/docker_api.py`, `main.py`, `features/docker/DockerPanel.tsx`, `BottomDrawer.tsx`, `tests/test_v17_features.py`):**
  - Added `GET /api/docker/status`, `POST /api/docker/container/{id}/{action}`, and `POST /api/docker/compose/{action}` with `DockerPanel.tsx` in the **Docker** bottom drawer tab.

### Chapter 44: GitHub & GitLab Account Linking, Auto-Push & `v1.8.0` Release (`feat/git-accounts-github-gitlab`)
*Goal: Authenticate HTTPS Git operations with GitHub and GitLab PATs without leaking tokens into `.git/config`, create remote repositories directly from PyForge, and ship `v1.8.0`.*
- **Backend (`db/store.py`, `services/git_accounts_service.py`, `services/git_service.py`, `api/git.py`, `schemas.py`, `tests/test_git_accounts.py`):**
  - Added the `git_accounts` SQLite table in `StateStore` storing provider (`github` / `gitlab`), host, username, and Personal Access Token.
  - Built `GitAccountsService` to verify PATs against GitHub/GitLab REST APIs, create remote repositories (`POST /api/git/accounts/create-repo`) and link `origin`, and generate short-lived `0700` `GIT_ASKPASS` helper scripts in `askpass_env()` for `git pull` / `git push` (deleted in a `finally` block).
- **Frontend (`features/git/GitAccountsModal.tsx`, `features/git/GitProviderIcon.tsx`, `features/git/GitPanel.tsx`, `App.tsx`):**
  - Added **GitHub** and **GitLab** provider icons, the **Git Accounts** modal for PAT linking and remote repo creation, and **Auto-push** (`Commit & Push`) in `GitPanel.tsx`.
- **Release (`v1.8.0`):**
  - Aligned `backend/`, `frontend/`, and `src-tauri/` to `1.8.0`, updated `README.md`, `docs/install-pyforge.md`, `docs/teachcloud-pyforge.html`, `docs/PyForge.md`, and `docs/roadmap.md`, and tagged `v1.8.0`.

### Chapter 45: SQL/DevOps Modes, PostgreSQL Viewer, Stack Presets & Lab Rich Output (`v1.9.0`)
*Goal: Expand PyForge for SQL, PostgreSQL, DevOps, Web, and ML workflows while keeping the core desktop installer lightweight.*
- **Editor & Built-in Docs (`CodeEditor.tsx`, `DocsBookModal.tsx`, `GitPanel.tsx`):**
  - Added `@codemirror/lang-sql` (PostgreSQL dialect) plus `@codemirror/legacy-modes` for Shell, Dockerfile/Containerfile, and INI/Conf; added `.env` pre-commit secret warning and offline `DocsBookModal.tsx` (`PyForge.md` + `user-guide.md`).
- **PostgreSQL Viewer & Stack Presets (`db_service.py`, `api/db.py`, `DatabasePanel.tsx`, `env_service.py`, `PackagesPanel.tsx`, `project_scaffold_service.py`):**
  - Added `db_connections` SQLite storage, `.env`/`docker-compose.yml` `DATABASE_URL` discovery, `psycopg` + `psql` support, CSV/JSON export, 1-click ML/Database/DevOps/Web `.venv` presets, and `ml` / `postgres-api` project templates.
- **Lab Rich Output & Tools Health (`scratchpad_service.py`, `ScratchpadPanel.tsx`, `api/health.py`, `SettingsModal.tsx`):**
  - Added inline `pandas`/`polars` `DataFrame` tables and `matplotlib` PNG rendering in the Scratchpad, plus `GET /api/health/tools` diagnostics in Settings.
