# PyForge — Architecture Blueprint & Finalized Decisions (ADR)

> **Status:** Architecture Locked (Pre-Development)  
> **License:** MIT  
> **Related Docs:** [`roadmap.md`](./roadmap.md) · [`tech-stack.md`](./tech-stack.md)

This document records the finalized architectural, UX, and tooling decisions for **PyForge** so development can begin cleanly without guesswork.

---

## 1. Finalized Decisions Summary

| Area | Decision | Rationale |
| :--- | :--- | :--- |
| **Desktop Architecture** | **Hybrid:** Python Backend + TypeScript UI in **Tauri v2** | Combines Python's strength for IDE tooling with a fast, lightweight native shell and modern web editor engine. |
| **Target OS** | **Linux first** for MVP; cross-platform-ready for Windows & macOS | Keeps solo v0.1 scope focused while avoiding Linux-only lock-in (e.g., localhost TCP + cross-platform abstractions). |
| **Primary Audience** | Everyday Python developers (web, backend, automation, scripting) | Focuses UX on fast editing, effortless virtual environments, running scripts, and `pytest`. |
| **Project Scope** | Solo open-source project (**MIT License**) | Favors lean, modular architecture and battle-tested open protocols over reinventing complex subsystems. |
| **Frontend Stack** | **React + TypeScript + Vite + Tailwind CSS** | Largest ecosystem for split panes, virtualized file trees, command palettes, and docking layouts. |
| **Code Editor Engine** | **CodeMirror 6** | Lightweight, modular, and customizable — lets PyForge establish its own original UX instead of looking like a VS Code clone. |
| **Backend Stack** | **Python 3.12+**, **FastAPI + Uvicorn**, **Pydantic v2**, **SQLite (FTS5)** | Async-native (`asyncio`), first-class WebSockets, strict schema validation, zero-config local storage. |
| **Shell ↔ Backend IPC** | Tauri spawns Python backend on `127.0.0.1:<random-port>` + per-session bearer token | Simple to debug, secure locally, works identically across Linux, macOS, and Windows. |
| **Python Intelligence** | **`basedpyright`** (LSP) + **`ruff`** (linting & formatting) | Best-in-class static typing, speed, and modern Python standards with standalone binary support. |
| **Visual Personality** | **Minimal Forge** (dark-first, subtle amber/forge accents, adaptive Code/Run/Debug modes) | Clean, low-clutter aesthetic with a recognizable PyForge identity. |
| **First Differentiator** | **Smart Python Environment Ribbon + 1-click Run & `pytest` Console** | Immediately solves everyday Python pain points (`venv`/`uv`/`poetry` switching and running code/tests). |
| **Monorepo Tooling** | **`uv`** (Python backend) + **`pnpm`** (React/TS frontend & Tauri) | Fast, deterministic lockfiles and clean workspace separation. |

---

## 2. Process Lifecycle & Security Model

### Startup & Shutdown Flow
```mermaid
sequenceDiagram
    participant User
    participant Tauri as Tauri v2 Shell (Rust)
    participant Py as PyForge Backend (FastAPI)
    participant UI as React + CodeMirror 6 UI

    User->>Tauri: Launch PyForge
    Tauri->>Tauri: Generate 32-byte random session token & pick free port on 127.0.0.1
    Tauri->>Py: Spawn backend process (PYFORGE_PORT, PYFORGE_TOKEN)
    Py->>Py: Bind 127.0.0.1:<port>, initialize SQLite & service managers
    Tauri->>Py: Poll GET /api/health until ready
    Tauri->>UI: Load WebView & expose { port, token } via Tauri invoke()
    UI->>Py: Connect REST (Bearer token) + WebSocket (/ws/events)
    User->>Tauri: Close PyForge window
    Tauri->>Py: Send graceful shutdown (SIGTERM / shutdown endpoint)
    Py->>Py: Stop LSP/DAP/PTY children & close SQLite cleanly
```

### Local Security Guardrails
- **Loopback Only:** Backend binds strictly to `127.0.0.1`, never `0.0.0.0`.
- **Per-Session Auth:** Every HTTP request requires `Authorization: Bearer <token>`; WebSocket connections authenticate during handshake.
- **Origin Restrictions:** FastAPI rejects requests from arbitrary web origins (only allowing Tauri's app origin and dev Vite origin in dev mode).
- **Workspace Path Validation:** File read/write endpoints normalize and verify paths before touching disk, preventing accidental traversal outside permitted roots.

---

## 3. Monorepo Directory Blueprint

```text
PyForge/
├── docs/                        # Vision, roadmap, tech stack, and architecture ADRs
│   ├── architecture.md
│   ├── roadmap.md
│   └── tech-stack.md
├── backend/                     # Python 3.12+ Core Engine (managed with uv)
│   ├── pyproject.toml
│   ├── uv.lock
│   ├── pyforge/
│   │   ├── main.py              # FastAPI app factory, lifespan, uvicorn entry
│   │   ├── config.py            # Runtime config (port, token, app data dir)
│   │   ├── api/
│   │   │   ├── deps.py          # Auth & service dependency injection
│   │   │   ├── health.py        # GET /api/health
│   │   │   ├── workspace.py     # Open/recent workspaces, settings
│   │   │   ├── files.py         # Tree, read, write, create, rename, delete
│   │   │   ├── search.py        # ripgrep project search
│   │   │   ├── envs.py          # Python interpreter & uv/venv/poetry discovery
│   │   │   ├── runner.py        # Run scripts & pytest sessions
│   │   │   └── ws.py            # WebSocket hub (events, PTY, LSP, runner)
│   │   ├── services/
│   │   │   ├── fs_service.py    # Safe file operations
│   │   │   ├── watcher.py       # watchfiles async file watcher
│   │   │   ├── env_service.py   # Environment detection & package inspection
│   │   │   ├── run_service.py   # Subprocess runner & pytest parser
│   │   │   ├── pty_service.py   # Cross-platform PTY terminal manager
│   │   │   ├── lsp_manager.py   # Generic LSP client bridge (basedpyright, ruff)
│   │   │   ├── dap_manager.py   # DAP debugger bridge (debugpy, Phase 5)
│   │   │   └── git_service.py   # Async git CLI wrapper (Phase 6)
│   │   ├── db/
│   │   │   └── store.py         # SQLite store (recent workspaces, cache, state)
│   │   └── schemas/             # Pydantic v2 request/response/event models
│   └── tests/                   # pytest + pytest-asyncio test suite
├── frontend/                    # React + TypeScript + Vite UI (managed with pnpm)
│   ├── package.json
│   ├── pnpm-lock.yaml
│   ├── src/
│   │   ├── app/                 # App shell, layout modes, theme tokens
│   │   ├── editor/              # CodeMirror 6 setup, extensions, LSP client glue
│   │   ├── features/
│   │   │   ├── explorer/        # File tree sidebar
│   │   │   ├── env-ribbon/      # Smart Python Environment Ribbon
│   │   │   ├── runner/          # Output console & pytest tree
│   │   │   ├── terminal/        # xterm.js integrated terminal
│   │   │   ├── search/          # Project-wide search panel
│   │   │   └── palette/         # Command Forge (Command Palette)
│   │   ├── lib/                 # Typed REST client, WebSocket manager, Tauri bridge
│   │   └── stores/              # Lightweight UI state (tabs, workspace, settings)
│   └── tests/                   # Vitest unit tests
├── src-tauri/                   # Minimal Rust desktop shell (Tauri v2)
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/
│       ├── main.rs
│       └── sidecar.rs           # Launch, monitor, and cleanly terminate Python backend
├── plugins/                     # Future Python plugin examples (Phase 7)
├── LICENSE                      # MIT License
└── README.md
```

---

## 4. API & Real-Time Communication Contract

### REST Endpoints (Request / Response)
- `GET /api/health` — Readiness check + backend version.
- `POST /api/workspace/open` — Open a folder, start file watcher, detect Python environments.
- `GET /api/files/tree` — Lazy-loaded directory listing (respecting `.gitignore` toggle).
- `GET /api/files/content` / `PUT /api/files/content` — Read/write file text with ETag/mtime conflict check.
- `POST /api/files/ops` — Create, rename, move, or delete files/folders.
- `POST /api/search` — Fast project search via `ripgrep`.
- `GET /api/envs` / `POST /api/envs/select` — Discover and switch active Python interpreter (`uv`, `.venv`, `poetry`, `conda`, system).
- `POST /api/run/start` / `POST /api/run/stop` — Launch Python file, module, or `pytest` target.

### WebSocket Channels (Real-Time Streams)
- `WS /ws/events` — JSON-RPC 2.0 notifications for file-system changes, environment updates, and backend diagnostics.
- `WS /ws/run/{run_id}` — Live stdout/stderr chunks and exit status for script and `pytest` runs.
- `WS /ws/terminal/{term_id}` — Bidirectional raw PTY stream (keystrokes, resize events, ANSI output) for `xterm.js`.
- `WS /ws/lsp/{language}` — JSON-RPC 2.0 passthrough bridging CodeMirror 6 to `basedpyright` and `ruff`.

#### Standard Event Envelope
```json
{
  "jsonrpc": "2.0",
  "method": "fs.changed",
  "params": {
    "kind": "modified",
    "path": "src/app.py"
  }
}
```

---

## 5. UX Direction — "Minimal Forge"

- **Visual Theme (Dark-First):** Deep charcoal/obsidian surfaces (`#0F1115`, `#161920`) paired with subtle warm **forge amber** (`#F59E0B` / `#D97706`) accents for active tabs, cursor highlights, focus indicators, and primary run actions. Crisp light theme planned via CSS design tokens.
- **Adaptive Modes (Low Clutter):**
  - **Code Mode (Default):** Clean file tree + CodeMirror 6 editor canvas + slim status bar.
  - **Run Mode:** Automatically reveals the Run / `pytest` output drawer when executing code, collapsible with a single shortcut.
  - **Debug Mode (Phase 5):** Reveals Call Stack, Variables, and Watch panels only during active debugging sessions.
- **Signature Feature — Smart Python Environment Ribbon:**
  - Always visible in the bottom status bar: shows active Python version, environment type (`uv`, `.venv`, `poetry`, `system`), and quick health status.
  - Clicking opens a lightweight popover to switch interpreters, create a new `.venv` via `uv`, or inspect installed packages without opening a terminal.

---

## 6. v0.1 "Walking Skeleton" Definition of Done

Before moving into full LSP (Phase 3), v0.1 is complete when a user on Linux can:
1. Launch PyForge as a Tauri desktop window with the FastAPI backend starting and shutting down automatically.
2. Open any local Python project folder and browse/create/rename/delete files in the Explorer.
3. Open multiple files in tabs, edit with **CodeMirror 6** Python syntax highlighting, undo/redo, find/replace, and save safely.
4. See the detected Python interpreter in the **Environment Ribbon**, click **Run** (or press shortcut), and watch live output stream in the bottom console.
5. Run backend unit tests (`pytest`) and frontend tests (`vitest`) cleanly in CI.
