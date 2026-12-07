# PyForge — The Complete Architecture, Technology & Engineering Book (`v0.1` → `v1.9.0`)

> **About This Book:**  
> This guide explains **PyForge** from the ground up—how it was designed, built step by step from Phase 0 through `v1.9.0`, what every language, framework, and package does, **why** each technology was chosen, how the code works internally, and how all the moving parts connect together.

---

## Table of Contents
1. [The Vision: Why PyForge Exists](#1-the-vision-why-pyforge-exists)
2. [Deep System Architecture & Flowcharts](#2-deep-system-architecture--flowcharts)
3. [Every Language & Technology Used (and Why)](#3-every-language--technology-used-and-why)
4. [Complete Package Inventory (`backend`, `frontend`, `src-tauri`)](#4-complete-package-inventory-backend-frontend-src-tauri)
5. [How PyForge Was Built — Step-by-Step Chronicle (`v0.1` → `v1.9.0`)](#5-how-pyforge-was-built--step-by-step-chronicle-v01--v190)
6. [How the Core Systems Work (With Real Code Patterns)](#6-how-the-core-systems-work-with-real-code-patterns)
7. [Design Ideas & Lessons for Future Versions (`v1.9.0+`)](#7-design-ideas--lessons-for-future-versions-v190)

---

## 1. The Vision: Why PyForge Exists

Most general-purpose editors either:
- Feel heavy and slow (Electron bundling a full Chromium browser + heavy extension hosts), or
- Treat Python as an afterthought that requires installing and configuring 10 plugins before you can lint, debug, switch `.venv`s, or run `pytest`.

**PyForge** was built around three core principles:
1. **Decoupled Python Core Engine:** All heavy IDE intelligence—filesystem operations, `basedpyright` LSP, `debugpy` DAP, `ruff` linting/formatting, `pytest` discovery/coverage, PTY terminals, Git, SQLite browsing, and Docker—runs in a dedicated **FastAPI + asyncio** Python backend (`pyforge-backend`).
2. **Lightweight Minimal Forge UI:** A fast **React 19 + TypeScript + Tailwind CSS v4 + CodeMirror 6** frontend that focuses on responsiveness, keyboard speed, and clean visual ergonomics.
3. **Native Desktop Shell (~34 MB):** **Tauri v2 (Rust)** wraps the UI using the OS's native webview (WebKitGTK on Linux, WebView2 on Windows, WKWebView on macOS) and spawns `pyforge-backend` as a bundled PyInstaller sidecar.

---

## 2. Deep System Architecture & Flowcharts

### 2.1 End-to-End Architecture & Request Lifecycle

```mermaid
flowchart TB
    subgraph Desktop["Native Desktop Shell (Tauri v2 / Rust)"]
        TauriMain["src-tauri/src/lib.rs\n1. Pick free localhost port\n2. Generate random Bearer token\n3. Spawn pyforge-backend sidecar\n4. Inject __PYFORGE_BRIDGE__ into WebView"]
        WebView["OS Native WebView\n(WebKitGTK / WebView2 / WKWebView)"]
        TauriMain --> WebView
    end

    subgraph Frontend["Minimal Forge UI (React 19 + TypeScript + Vite)"]
        App["App.tsx\nTabs, Split Panes, File Menu,\nCommand Forge, Modals, Shortcuts"]
        Editor["CodeEditor.tsx (CodeMirror 6)\nLSP, Ruff Quick-Fix, Coverage Gutter,\nBreakpoints, Git Blame, Spell Check"]
        Sidebar["Left Sidebar\nExplorer, Search, Git Workbench,\nDebug, Test Explorer, Packages, Plugins"]
        Drawer["BottomDrawer.tsx (Resizable)\nRun Console, Scratchpad Lab, PTY Terminal,\nReferences, SQLite DB, API Tester, Docker"]
        ApiClient["frontend/src/lib/api.ts\nREST + WebSocket Client\n(Authorization: Bearer <token>)"]

        WebView --> App
        App --> Editor
        App --> Sidebar
        App --> Drawer
        App --> ApiClient
    end

    subgraph Backend["Python Core Engine (FastAPI + Uvicorn + asyncio)"]
        Auth["deps.py\nverify_token (Bearer Auth)\nrequire_workspace"]
        Routers["API Routers (/api/* & /ws/*)\nfiles, workspace, ruff, envs, runner,\ndebug, git, tests, db, http, docker, plugins, ai"]
        Store["StateStore (pyforge.sqlite3 WAL)\nRecent workspaces, settings, sessions,\nLSP configs, run configs, git_accounts"]

        subgraph Services["Async Service Layer"]
            FS["FileSystemService\n(resolve_safe sandbox)"]
            LSP["LspManager\n(basedpyright / multi-lang JSON-RPC)"]
            DAP["DapManager\n(debugpy DAP bridge)"]
            Ruff["RuffService\n(check / fix / format)"]
            PTY["PtyService\n(pty / pywinpty)"]
            Git["GitService + GitAccountsService\n(status, diff, hunk, GIT_ASKPASS, GitHub/GitLab)"]
            Lab["ScratchpadService\n(persistent Python kernel)"]
            TestEx["TestExplorerService\n(pytest + trace coverage)"]
            DockerSvc["docker_service.py\n(containers & compose)"]
        end

        ApiClient -->|"HTTP JSON + WS"| Auth
        Auth --> Routers
        Routers --> Services
        Services --> Store
    end

    subgraph External["Local OS & External Tools"]
        PyVenv["Project .venv / uv / conda / poetry\n(Python 3.12+ / 3.14)"]
        Tools["git, ruff, basedpyright, debugpy,\npytest, docker, ollama"]
        Remotes["GitHub API / GitLab API\n(HTTPS + PAT)"]

        LSP --> PyVenv
        DAP --> PyVenv
        TestEx --> PyVenv
        Lab --> PyVenv
        Ruff --> Tools
        DockerSvc --> Tools
        Git --> Tools
        Git --> Remotes
    end
```

### 2.2 Desktop Boot & Sidecar Security Flow

```mermaid
sequenceDiagram
    participant User
    participant Rust as Tauri v2 (Rust)
    participant Sidecar as pyforge-backend (PyInstaller)
    participant UI as React Frontend (WebView)

    User->>Rust: Launch PyForge
    Rust->>Rust: Bind TcpListener("127.0.0.1:0") -> free port P
    Rust->>Rust: Generate 32-byte random session token T
    Rust->>Sidecar: Spawn with --host 127.0.0.1 --port P --token T
    Sidecar->>Sidecar: Start FastAPI + Uvicorn + SQLite WAL
    Sidecar-->>Rust: Ready on http://127.0.0.1:P/api/health
    Rust->>UI: Open window + inject window.__PYFORGE_BRIDGE__ = { baseUrl, token }
    UI->>Sidecar: GET /api/health (Bearer T)
    Sidecar-->>UI: { status: "ok", version: "1.9.0" }
    UI->>Sidecar: GET /api/settings, /api/git/accounts, /api/workspace/recent
```

### 2.3 Editor Intelligence, Run, Debug & GitHub/GitLab Push Flow

```mermaid
flowchart LR
    Edit["User edits main.py\nin CodeMirror 6"] --> Debounce["Debounced Sync"]
    Debounce --> LspDidChange["WS /ws/lsp\ndidChange -> basedpyright"]
    Debounce --> RuffCheck["POST /api/ruff/check\nWavy squiggles + 💡 Quick Fix"]
    Debounce --> AutoSave{"Auto-Save\nenabled?"}
    AutoSave -->|"Yes (skipFormat: true)"| SaveRaw["Save without stripping\ntrailing empty lines"]
    AutoSave -->|"Manual Ctrl+S (Fmt: On)"| FormatSave["ruff format -> write_file\n(preserve cursor position)"]

    Edit -->|"Click Run / Ctrl+Enter"| RunWS["WS /ws/run\nRunService + .env loader"]
    RunWS -->|"Stderr traceback"| ExplainAI["Explain (AI)\nOllama / OpenAI-compatible"]

    Edit -->|"Click Cov in Test Explorer"| CovAPI["POST /api/tests/coverage\nPython trace -> missing_lines"]
    CovAPI --> CovGutter["coverageGutter.ts\nHighlight uncovered lines"]

    Edit -->|"Stage + Commit + Auto-Push"| GitCommit["POST /api/git/commit"]
    GitCommit --> AskPass["GitAccountsService.askpass_env()\nMatches origin host -> temp GIT_ASKPASS"]
    AskPass --> GitPush["POST /api/git/push\nHTTPS push to GitHub / GitLab"]
```

### 2.4 Development Roadmap Flowchart (From `docs/roadmap.md`: Phase 0 → `v1.9.0`)

```mermaid
flowchart TD
    P0["Phase 0: Architecture & Repo Setup\nFastAPI + React + TS + Vite + Tailwind + SQLite WAL"] --> P1["Phase 1: Core Workbench (v0.1)\nSafe File I/O, Explorer, CodeMirror 6 Tabs, Settings"]
    P1 --> P2["Phase 2: Editor Productivity (v0.2)\nProject Search/Replace, Command Forge, Split Panes"]
    P2 --> P3["Phase 3: Python Intelligence (v0.3)\nbasedpyright LSP, Ruff Squiggles, Smart Env Ribbon"]
    P3 --> P4["Phase 4: Integrated PTY Terminal (v0.4)\npty / pywinpty + xterm.js over WebSocket"]
    P4 --> P5["Phase 5: Visual Python Debugger (v0.5)\ndebugpy DAP, Breakpoint Gutter, Variables, Call Stack"]
    P5 --> P6["Phase 6: Git Workbench (v0.6)\nStatus, Unified/Side-by-Side Diff, Stage, Commit, Branches"]
    P6 --> P7["Phase 7: Python Plugin SDK (v0.7)\nplugin.toml, Hooks, Custom Themes, Built-in Plugins"]
    P7 --> P8["Phase 8: Native Desktop Shell (v1.0.0)\nTauri v2 Rust Shell + PyInstaller Sidecar + Auth Token"]
    P8 --> V11["v1.1.0 - v1.3.0: Testing, Sync & Keymaps\npytest Explorer, Run Configs, Git Pull/Push, Blame,\n9+ Languages, Default/VSCode/PyCharm/Vim Keymaps"]
    V11 --> V14["v1.4.0: Project & Package Productivity\nRuff Auto-Fix, 1-Click Updater, 6-Template Wizard,\nPackages Browser, Spell Check"]
    V14 --> V15["v1.5.0: Docs & AI Navigation\nMarkdown Live Preview, Breadcrumbs, Ctrl+G,\nWorkspace Ruff Fix, AI Traceback Explainer"]
    V15 --> V16["v1.6.0: Python + Web & DB Workflows\nSQLite Database Viewer, HTTP API Tester,\nPytest Coverage View"]
    V16 --> V17["v1.7.0: Coverage, Docker & UX Polish\nCoverage Gutter, Docker/Compose Panel, Ruff Quick-Fix,\nFile Menu, 4-Space Tab, Resizable Drawer, pnpm dev"]
    V17 --> V18["v1.8.0: GitHub & GitLab Accounts\nPAT Login, Provider Icons, GIT_ASKPASS Push/Pull,\nAuto-Push, Create Remote Repo"]
    V18 --> V19["v1.9.0: SQL, Postgres, DevOps & ML\nSQL/Shell/Dockerfile Modes, PostgreSQL Viewer,\nML/DevOps/DB Presets, Lab Plots, Tools Health Check"]
```

---

## 3. Every Language & Technology Used (and Why)

| Technology | Role in PyForge | Why It Was Chosen |
| :--- | :--- | :--- |
| **Python 3.12+** | Core IDE backend, plugin runtime, test/coverage runner, scratchpad kernel | Native ecosystem access (`debugpy`, `ruff`, `pytest`, `trace`, `sqlite3`, `ast`, `venv`) with zero translation overhead. |
| **FastAPI + Uvicorn** | Async HTTP REST & WebSocket server | Automatic Pydantic validation, native `asyncio` subprocess streaming for LSP/DAP/Run/PTY, and fast startup. |
| **Pydantic v2** | Request/response schemas & settings validation | Strict type safety across all ~60+ API endpoints and SQLite JSON payloads. |
| **SQLite (WAL mode)** | App state (`pyforge.sqlite3`) + built-in DB viewer | Zero-config, crash-safe local persistence for workspaces, sessions, settings, run configs, and Git accounts. |
| **TypeScript 5.8** | Frontend application & editor extensions | Prevents runtime bugs across complex IDE state (tabs, split panes, LSP, debugger frames, Git diffs). |
| **React 19** | Component UI workbench | Declarative state management for multi-pane layouts, modals, sidebars, and live streaming consoles. |
| **Tailwind CSS v4** | Minimal Forge Dark/Light styling | Rapid, consistent dark-first UI design with tiny production CSS output (~9.5 KB gzipped). |
| **CodeMirror 6** | Modular code editor engine | Much lighter than Monaco; extensible via `StateField`, `StateEffect`, `Compartment`, and `Decoration` for LSP, Ruff, Debug gutter, Coverage, Blame, and Vim/VS Code/PyCharm keymaps. |
| **xterm.js** | Integrated interactive terminal | Industry-standard terminal emulator supporting colors, interactive TUIs, and resize fitting over WebSockets. |
| **Vite 6 + pnpm** | Frontend bundler & package manager | Instant HMR (`pnpm dev`) and code-split production bundles (`vendor-codemirror-core`, `vendor-xterm`, `vendor-react`). |
| **Tauri v2 (Rust)** | Native desktop shell & auto-updater | ~34 MB installers instead of ~150+ MB Electron apps; memory-safe process spawning and signed updater artifacts. |
| **PyInstaller** | Standalone backend sidecar bundler | Packages `pyforge-backend` into a single native binary so end users don't need Python pre-installed just to launch the IDE. |

---

## 4. Complete Package Inventory (`backend`, `frontend`, `src-tauri`)

### 4.1 Backend Python Packages (`backend/pyproject.toml`)
- **Runtime dependencies:**
  - `fastapi>=0.115.0` — REST & WebSocket API framework.
  - `uvicorn[standard]>=0.34.0` — ASGI server with WebSocket & HTTP/1.1 support.
  - `pydantic>=2.10.0` & `pydantic-settings>=2.7.0` — Data validation and environment config (`Settings`).
  - `basedpyright>=1.40.2` — Fast Python type-checker & Language Server (hover, completion, go-to-def, references, rename).
  - `debugpy>=1.8.22` — Microsoft's Debug Adapter Protocol (DAP) engine for Python breakpoints, stepping, and variable inspection.
  - `watchfiles>=1.0.0` — Rust-backed filesystem watcher pushing live file-change events over WebSocket.
  - `pywinpty>=2.0.14` *(Windows only)* — Native ConPTY terminal support on Windows (Linux/macOS use stdlib `pty`).
- **Dev dependencies:**
  - `pytest>=8.3.0`, `pytest-asyncio>=0.25.0`, `httpx>=0.28.0` — Async FastAPI `TestClient` and backend test suite (40 tests).
  - `ruff>=0.11.0` — Ultra-fast Python linter and formatter (used both in CI and live inside PyForge's editor).

### 4.2 Frontend NPM Packages (`frontend/package.json`)
- **UI & Icons:** `react` (`^19.1.0`), `react-dom` (`^19.1.0`), `lucide-react` (`^0.487.0`).
- **CodeMirror 6 Core & Modes:**
  - `codemirror`, `@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/autocomplete`, `@codemirror/search`, `@codemirror/language`, `@codemirror/legacy-modes`, `@lezer/highlight`.
  - Language packs: `@codemirror/lang-python`, `@codemirror/lang-javascript`, `@codemirror/lang-html`, `@codemirror/lang-css`, `@codemirror/lang-json`, `@codemirror/lang-markdown`, `@codemirror/lang-yaml`, `@codemirror/lang-sql`.
  - `@replit/codemirror-vim` — Full Vim modal editing preset.
- **Terminal & Desktop Bridge:**
  - `@xterm/xterm`, `@xterm/addon-fit` — Interactive PTY terminal.
  - `@tauri-apps/api`, `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-process`, `@tauri-apps/plugin-updater` — Native folder picker, restart, and 1-click signed app updates.
- **Tooling & Tests:** `typescript`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`.

### 4.3 Desktop Rust Crates (`src-tauri/Cargo.toml`)
- `tauri` (`2`), `tauri-build` (`2`), `tauri-plugin-dialog` (`2`), `tauri-plugin-process` (`2`), `tauri-plugin-updater` (`2`), `serde`, `serde_json`, `rand` (`0.8`).

---

## 5. How PyForge Was Built — Step-by-Step Chronicle (`v0.1` → `v1.9.0`)

1. **Phase 0–1 — Core Engine & Minimal Forge UI (`v0.1`):**
   - Built `FastAPI` backend (`fs_service.py` with `resolve_safe()` path-traversal protection), `StateStore` (SQLite WAL), and React + CodeMirror 6 workbench with Explorer, Tabs, and Settings.
2. **Phase 2 — Editor Productivity & Search (`v0.2`):**
   - Added project-wide Search & Replace (`search_service.py`), Command Forge (`Ctrl+P` / `Ctrl+Shift+P`), split-pane editing, and multi-file tabs.
3. **Phase 3 — Python Intelligence (`v0.3`):**
   - Integrated `basedpyright` over JSON-RPC (`lsp_manager.py` + `pythonLspExtension.ts`), `RuffService` live lint squiggles, Format-on-Save, and Smart Python Environment Ribbon (`uv`, `.venv`, `poetry`, `conda`).
4. **Phase 4–5 — PTY Terminal & Visual Debugger (`v0.4`–`v0.5`):**
   - Built `pty_service.py` + `xterm.js` (`Ctrl+\``) and `dap_manager.py` (`debugpy`) with clickable breakpoint gutter (`F9`), stepping (`F5`/`F10`/`F11`), Call Stack, Locals/Globals, and Watch/Evaluate.
5. **Phase 6–7 — Git Workbench & Plugin SDK (`v0.6`–`v0.7`):**
   - Built `git_service.py` + `GitPanel.tsx` (status, unified/side-by-side diffs, hunk staging, blame, branch switcher) and a Python Plugin System (`plugin_service.py`, `plugin.toml`, hooks, custom themes).
6. **Phase 8 — Tauri v2 Native Desktop Shell (`v1.0.0`):**
   - Wrapped PyForge in Tauri v2 (`src-tauri/`) with PyInstaller sidecar bundling (`build-sidecar.sh`, `build-desktop.sh`) and dynamic port/token handoff.
7. **`v1.1.0`–`v1.3.0` — `pytest` Test Explorer, Run Configs & Multi-Language:**
   - Added structured `pytest` tree, named Run Configurations + `.env` loader, Git Pull/Push, keymap presets (Default, VS Code, PyCharm, Vim), 9+ language modes, Windows `pywinpty`, and GitHub Actions release CI.
8. **`v1.4.0`–`v1.5.0` — Project Wizard, Packages Browser, Markdown Preview & AI Explainer:**
   - Added 6-template Project Wizard, Packages Browser (`Install`/`Upgrade`/`Uninstall`/`requirements.txt`), 1-click Tauri updater, Spell Check, Markdown Live Preview (`Ctrl+Shift+V`), Breadcrumbs + Go-to-Line (`Ctrl+G`), Workspace Ruff Fix, and AI Traceback Explainer (`/api/ai/explain`).
9. **`v1.6.0` — Web & DB Workflows:**
   - Added SQLite Database Viewer (`DatabasePanel.tsx`), HTTP API Tester (`HttpTesterPanel.tsx`), and Pytest Line Coverage view.
10. **`v1.7.0` — Coverage Gutter, Docker, Inline Quick-Fix & UX Polish:**
    - Added Editor Coverage Gutter Highlights (`coverageGutter.ts`), Docker/Compose Panel (`DockerPanel.tsx`), Inline Ruff `💡 Quick Fix` hover button, top-bar `File` dropdown, Explorer right-click menu, 4-space Python `Tab` indentation, Auto-Save cursor preservation, resizable bottom drawer, dark `<select>` fix, and single-command `pnpm dev`.
11. **`v1.8.0` — GitHub & GitLab Account Linking:**
    - Added `GitAccountsService` (`git_accounts_service.py`), `GitAccountsModal.tsx`, `GitProviderIcon.tsx`, `GIT_ASKPASS` HTTPS push/pull, remote repo creation, and **Auto-push** (`Commit & Push`).
12. **`v1.9.0` — SQL, PostgreSQL, DevOps, Web & ML Stacks:**
    - Added SQL/Shell/Dockerfile/INI highlighting, PostgreSQL viewer (`db_connections`, `.env`/Compose discovery, CSV/JSON export), 1-click ML/Database/DevOps/Web `.venv` stack presets, Lab DataFrame/Matplotlib rich output, `GET /api/health/tools`, `.env` pre-commit guard, and built-in `DocsBookModal` (`PyForge.md` + `user-guide.md`).

---

## 6. How the Core Systems Work (With Real Code Patterns)

### 6.1 Path Sandboxing (`FileSystemService.resolve_safe`)
Every file read, write, search, or Git operation resolves paths relative to `workspace_root` and verifies the resolved path never escapes the workspace boundary (raising `PathSecurityError` → HTTP `403`).

### 6.2 CodeMirror 6 Extensions (`CodeEditor.tsx`)
PyForge keeps the editor fast by composing isolated CodeMirror `StateField` + `StateEffect` + `Compartment` extensions:
- `langCompartment` & `keymapCompartment` reconfigure syntax highlighting and keymaps (`Default`, `VS Code`, `PyCharm`, `Vim`) without destroying undo history.
- `ruffDiagnosticsExtension` maps Ruff line/col ranges to `Decoration.mark` squiggles and renders a `hoverTooltip` with `{ hideOnChange: true }` and a `💡 Quick Fix` button.
- `coverageGutterExtension` highlights uncovered lines via `Decoration.line({ class: "cm-forge-cov-missing" })`.
- `indentUnit.of("    ")`, `EditorState.tabSize.of(4)`, and `indentWithTab` ensure Python 4-space indentation works on `Tab`, `Shift+Tab`, and `Enter`.

### 6.3 Secure GitHub / GitLab Push (`GIT_ASKPASS`)
Instead of embedding personal tokens into `.git/config` remote URLs (which risks leaking tokens), `GitAccountsService.askpass_env()` inspects `git remote get-url origin`, matches the host against `git_accounts` in SQLite, creates a temporary `0700` helper script for the single `git push`/`pull` subprocess, and deletes it immediately in a `finally` block.

---

## 7. Design Ideas & Lessons for Future Versions (`v1.9.0+`)

1. **Keep the Core Installer Small (~34 MB):** Never bundle `torch`, `postgresql`, or `node` inside the `.deb`/`.msi`/`.dmg`. Install project dependencies on demand into `.venv`.
2. **`v1.9.0` Roadmap Highlights:**
   - **SQL, Shell, Dockerfile & Config Highlighting:** Add `@codemirror/lang-sql` (`.sql` PostgreSQL/SQLite dialects) plus `@codemirror/legacy-modes` for Shell (`.sh`, `.bash`, `.env*`), `Dockerfile` / `Containerfile`, and `.ini`/`.cfg`/`.conf`.
   - **PostgreSQL Viewer & Auto-Discovery:** Extend `DatabasePanel.tsx` with `postgresql://` connection profiles (`psycopg[binary]`), 1-click `.env` / `docker-compose.yml` `DATABASE_URL` discovery, and CSV/JSON query export alongside SQLite.
   - **Curated ML, DevOps, DB & Web Stack Presets:** Add 1-click `.venv` stack bundle installs in `NewProjectModal.tsx` and `PackagesPanel.tsx` (`numpy`/`pandas`/`scikit-learn`/`torch`, `sqlalchemy`/`alembic`/`psycopg[binary]`, `ansible`/`boto3`/`paramiko`, `fastapi`/`jinja2`/`playwright`).
   - **Lab Rich Output, `.env` Secret Safety & Tools Health Check:** Render `pandas.DataFrame` tables and `matplotlib` plots in the Scratchpad, mask secrets in `.env` files with a pre-commit guard, and add a system tools check (`git`, `uv`, `ruff`, `basedpyright`, `pytest`, `debugpy`, `rg`, `docker`, `psql`, `ollama`) in Settings.
