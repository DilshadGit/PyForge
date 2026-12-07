# PyForge — Technology Stack, Languages & Backend Framework Guide

> **Purpose:** Complete list of all technologies needed to build **PyForge**, why each one is chosen, which languages are needed alongside Python, and the best backend framework to use.  
> **Finalized Decisions:** See [`architecture.md`](./architecture.md) for the locked-in stack, monorepo blueprint, and API contract.

---

## 1. Architectural Overview (Python-First Design)

A modern code editor has two very different workloads:
1. **IDE Brain (Backend / Core Engine):** Project indexing, file watching, managing Language Servers (LSP), debugging (DAP), running terminals (PTY), Git commands, Python environments, and plugins. → **Python shines here.**
2. **Interactive UI & Text Rendering (Frontend / Desktop Shell):** Smooth 60–120 FPS scrolling, split panes, syntax-highlighted text buffers, command palettes, rich themes, and responsive panels. → **Web technologies (TypeScript + CSS) inside a lightweight native shell (Tauri) shine here.**

```mermaid
flowchart TB
    subgraph DesktopApp["PyForge Desktop Window (Tauri / Rust Shell)"]
        UI["Frontend UI (TypeScript + React/Svelte)"]
        Editor["Code Editor Surface (CodeMirror 6 / Monaco)"]
        TermUI["Terminal UI (xterm.js)"]
    end

    UI <-->|"WebSockets (JSON-RPC 2.0) + REST over Localhost / Unix Socket"| Backend

    subgraph Backend["PyForge Core Engine (Python 3.12+ / FastAPI + asyncio)"]
        WS["Workspace & File Watcher"]
        LSPMgr["LSP Client Manager"]
        DAPMgr["DAP Debug Manager"]
        PTYMgr["PTY Terminal Manager"]
        EnvMgr["Python Env & Task Runner"]
        GitMgr["Git Service"]
        PluginHost["Python Plugin Host"]
        DB["SQLite (FTS5 Index & Cache)"]
    end

    LSPMgr <-->|"stdio JSON-RPC"| LS["Language Servers (basedpyright, ruff, etc.)"]
    DAPMgr <-->|"DAP"| DBG["Debuggers (debugpy, etc.)"]
    PTYMgr <-->|"OS PTY"| Shell["System Shell (bash, zsh, PowerShell)"]
    WS <-->|"ripgrep / watchfiles"| FS["Local Project Files"]
```

---

## 2. Languages Needed (and Why)

You want **Python** as the default language, which is an excellent choice for PyForge's core brain and plugin ecosystem. Here is every language involved and why it is needed:

| Language | Role in PyForge | Required? | Why It Is Needed |
| :--- | :--- | :--- | :--- |
| **Python (3.12+)** | **Primary / Default Language** — Core backend engine, LSP/DAP orchestration, environment manager, task runner, Git service, plugin SDK. | **Yes (Core)** | Matches your preference, has best-in-class tooling for Python workflows, strong `asyncio` support for managing concurrent subprocesses, and lets Python users write PyForge plugins natively. |
| **TypeScript (+ HTML/CSS)** | **Desktop Frontend UI** — Window layout, file tree, tabs, settings, diff viewer, editor integration. | **Yes** *(for recommended Hybrid architecture)* | Modern IDE UIs need complex layouts, animations, custom themes, and battle-tested text editors (CodeMirror 6 / Monaco). TypeScript adds type safety so UI state and backend messages stay in sync. |
| **Rust** | **Desktop Shell (Tauri)** & optional performance-critical native modules (via **PyO3**). | **Light / Optional** | Tauri uses a tiny amount of Rust glue to host the native OS window (far lighter on RAM than Electron). Later, if any Python indexing step becomes slow, you can accelerate just that hotspot in Rust with `PyO3` (the same pattern used by `ruff` and `uv`). |
| **SQL (SQLite)** | **Local Workspace Database** — Symbol cache, recent projects, search index, editor state. | **Light** | Embedded zero-config database already built into Python's standard library (`sqlite3`). |

> **What if you want 100% Pure Python (zero TypeScript/Rust)?**  
> You *can* build PyForge purely in Python using **PySide6 (Qt 6)** + **QScintilla**. See the comparison table in Section 4 to decide which path fits your goals best.

---

## 3. Best Backend Framework for PyForge

### Top Recommendation: **FastAPI + Uvicorn (ASGI) + WebSockets (with JSON-RPC 2.0)**

For a local/hybrid IDE backend written in Python, **FastAPI** paired with Python's native `asyncio` is the strongest choice.

#### Why FastAPI is the Best Fit
1. **Async-First (`asyncio`) by Design:** An IDE backend spends most of its time juggling concurrent I/O — streaming terminal output, watching files, talking to multiple LSP servers, handling debugger events, and running `git` or `pytest` processes simultaneously. FastAPI runs on ASGI (`uvicorn`), so it handles all of these concurrently without blocking.
2. **First-Class WebSockets for Real-Time Events:** IDEs are event-driven (diagnostics arriving from a language server, breakpoint hits, file changes on disk, live terminal keystrokes). WebSockets give low-latency, full-duplex streaming between the UI and Python backend.
3. **Pydantic v2 Schema Validation & Type Safety:** Every request, response, workspace config, and plugin message is strictly validated. You can even auto-generate TypeScript interfaces from FastAPI's OpenAPI schema so frontend and backend never drift out of sync.
4. **Clean Separation of REST + Real-Time Streams:**
   - Use **HTTP/REST** for simple request/response actions (open workspace, read file, list Python environments, load settings).
   - Use **WebSockets (JSON-RPC 2.0)** for real-time streams (LSP messages, DAP debug sessions, PTY terminal I/O, file watcher events).
5. **Future-Proof (Local Today, Remote Tomorrow):** Because the backend communicates over local HTTP/WebSockets (or Unix Domain Sockets for extra security and speed), PyForge can later support **Remote SSH / Docker / Cloud Workspaces** with minimal architectural changes.

#### Why NOT Other Python Frameworks?
- **Django:** Built for database-backed web apps with ORM, templates, and admin panels. Too heavy and opinionated for an event-driven local IDE engine.
- **Flask:** Historically WSGI (synchronous). While it added partial async support, it lacks FastAPI's native WebSocket ergonomics, Pydantic validation, and ASGI concurrency model.
- **Pure `asyncio` (no framework) / `pygls`:** Great for raw lowest-level IPC over `stdio`, and actually works well *inside* your backend for talking to LSP servers. However, building your entire frontend-to-backend API on raw sockets means reinventing routing, serialization, validation, and error handling that FastAPI gives you out of the box.

---

## 4. Desktop UI & Shell Choice (Two Viable Paths)

Before starting development, choose between these two proven desktop architectures:

| Criteria | Path A: **Tauri v2 + TypeScript + Python Backend** *(Recommended)* | Path B: **PySide6 (Qt 6) + Pure Python** |
| :--- | :--- | :--- |
| **Languages Used** | Python (backend) + TypeScript/CSS (UI) + minimal Rust (shell) | Python only (C++ under the hood via Qt) |
| **Editor Engine** | **CodeMirror 6** or **Monaco Editor** (best-in-class modern editing) | **QScintilla** or custom `QPlainTextEdit` (older, more manual work) |
| **UI Polish & Theming** | Very easy (CSS, Tailwind, custom layouts, smooth animations) | Harder (Qt Style Sheets / QSS are more restrictive) |
| **RAM & Binary Size** | Lightweight (~40–80 MB RAM; uses OS native webview, unlike Electron's ~300 MB+) | Very lightweight & native OS feel |
| **Remote / Web Potential** | Easy — UI can run in a browser for remote coding later | Desktop-only |
| **Learning Curve** | Medium (two ecosystems: Python + TS) | Lower if you only know Python |

> **Why Tauri over Electron?** Electron bundles an entire Chromium browser + Node.js runtime, leading to large downloads (100+ MB) and heavy memory usage. **Tauri v2** uses the operating system's built-in webview, produces tiny installers, and lets your **Python backend** do the heavy lifting instead of Node.js.

---

## 5. Complete Technology Stack & Rationale

### A. Backend Core (Python)
| Technology | Purpose | Why Choose It |
| :--- | :--- | :--- |
| **Python 3.12+** | Core backend runtime | Modern typing syntax, major speed improvements, strong `asyncio` task groups. |
| **FastAPI + Uvicorn** | Backend API & WebSocket server | Async-native, fast, Pydantic validation, seamless WebSocket + REST support. |
| **Pydantic v2** | Data models & settings schemas | Rust-powered validation core (`pydantic-core`), super fast JSON serialization. |
| **SQLite + FTS5** | Local index, cache, workspace state | Zero-setup embedded DB built into Python; FTS5 gives fast full-text symbol lookup. |
| **`watchfiles`** | File system change monitoring | Python wrapper around Rust's `notify` crate — ultra-fast, low CPU, cross-platform. |
| **`uv`** | Development & user env management | Extremely fast modern Python package & virtualenv manager (written in Rust). |

### B. Editor Surface & UI (Frontend — Path A)
| Technology | Purpose | Why Choose It |
| :--- | :--- | :--- |
| **Tauri v2** | Cross-platform desktop shell | Native OS window, system menus, file dialogs, low memory footprint, built-in sidecar support for launching the Python backend. |
| **TypeScript** | Frontend application logic | Prevents UI bugs and keeps backend JSON contracts strictly typed. |
| **React** *(or Svelte)* | UI component framework | Massive ecosystem for docking/split-pane libraries, virtualized file trees, and command palettes. *(Svelte is a lighter alternative with less boilerplate.)* |
| **CodeMirror 6** *(recommended)* or **Monaco** | Code editor engine | **CodeMirror 6** is modular, lightweight, mobile/desktop friendly, and easy to customize for your own original UX. **Monaco** (VS Code's editor) has more built-in widgets out of the box but is heavier and harder to deeply customize. |
| **Tailwind CSS** | Styling & theme tokens | Rapid UI iteration with CSS variables for instant custom Dark/Light/User themes. |
| **xterm.js** | Integrated terminal renderer | Industry-standard GPU-accelerated terminal emulator used by major editors. |

### C. Code Intelligence, Parsing & Tooling (Do NOT Reinvent These!)
| Technology | Purpose | Why Choose It |
| :--- | :--- | :--- |
| **Tree-sitter** | Incremental syntax parsing & highlighting | Parses code into a live syntax tree on every keystroke in milliseconds; powers accurate highlighting, folding, and structural selection across 100+ languages. |
| **LSP (Language Server Protocol)** | Autocomplete, go-to-definition, hover, refactoring | Open standard so PyForge doesn't have to build a custom compiler/analyzer for every language. |
| **`basedpyright` / `pyright`** *(or `jedi-language-server`)* | Python language server | Deep static type checking, fast completion, and accurate symbol navigation for Python. |
| **`ruff`** | Python linter & code formatter | Written in Rust, 10–100x faster than Flake8/Black/isort combined, supports LSP mode natively. |
| **DAP (Debug Adapter Protocol) + `debugpy`** | Visual debugging | Open protocol for breakpoints, stepping, and variable inspection; `debugpy` is the gold-standard Python debugger backend. |
| **`ripgrep` (`rg`)** | Project-wide search | Unmatched speed for regex/text search across huge codebases while automatically respecting `.gitignore`. |

### D. Terminal, Git & Process Execution
| Technology | Purpose | Why Choose It |
| :--- | :--- | :--- |
| **`pty` (Linux/macOS) + `pywinpty` (Windows)** | Pseudo-terminal backend | Gives users a real interactive shell (colors, prompts, `Ctrl+C`, interactive CLIs) inside PyForge. |
| **Async `git` CLI wrapper** *(or `pygit2`)* | Version control integration | Calling the system `git` binary asynchronously via `asyncio.create_subprocess_exec` guarantees 100% compatibility with user SSH keys, GPG signing, and Git hooks. |

### E. Testing, Quality & Packaging
| Technology | Purpose | Why Choose It |
| :--- | :--- | :--- |
| **`pytest` + `pytest-asyncio`** | Backend unit & integration tests | Standard Python testing framework with clean async support. |
| **Vitest + Playwright** | Frontend & end-to-end UI tests | Fast unit tests for UI components and automated desktop/browser workflow testing. |
| **Nuitka** or **PyInstaller** *(or embedded Python standalone build)* | Bundling the Python backend | Packages PyForge's Python backend as a self-contained sidecar so end users don't have to install backend dependencies manually. |
| **Tauri Bundler + GitHub Actions** | Cross-platform installers & CI | Automates building `.AppImage`/`.deb` (Linux), `.msi` (Windows), and `.dmg` (macOS) on every release. |

### F. Planned Additions for `v1.9.0` (SQL, PostgreSQL, DevOps & ML Stacks)
| Technology | Purpose | Why Choose It |
| :--- | :--- | :--- |
| **`@codemirror/lang-sql`** | `.sql` syntax highlighting & dialect support | Official CodeMirror 6 SQL mode supporting PostgreSQL and SQLite dialects cleanly without heavy parser overhead. |
| **`@codemirror/legacy-modes` (Shell, Dockerfile, INI)** | `.sh`/`.bash`/`.env*`, `Dockerfile`/`Containerfile`, `.ini`/`.cfg`/`.conf` highlighting | Lightweight StreamLanguage modes already included in `@codemirror/legacy-modes` with zero extra bundle bloat. |
| **`psycopg[binary]` (v3)** | PostgreSQL database viewer driver | Modern, fast sync/async Python PostgreSQL driver; installed on demand or in `.venv` so the core desktop installer stays ~34 MB. |
| **Curated `.venv` Stack Presets** | 1-click ML, DB, DevOps & Web package bundles | Installs heavy ecosystems (`torch`, `scikit-learn`, `pandas`, `matplotlib`, `sqlalchemy`, `alembic`, `ansible`, `boto3`, `playwright`) per-project in `.venv` instead of bundling them into PyForge itself. |

---

## 6. Key Engineering Advice Before You Write Line 1

1. **Use Open Protocols (LSP + DAP + Tree-sitter):** Trying to write your own Python parser, type checker, and debugger from scratch takes years. Integrating LSP, DAP, and Tree-sitter lets you deliver PyCharm-grade intelligence in a fraction of the time while supporting other languages automatically.
2. **Keep the Editor Core Decoupled from the UI:** Never mix file I/O, Git logic, or LSP logic into UI components. Every action should go through clean backend services so you can test the entire IDE engine with `pytest`.
3. **Secure Your Local Backend:** If using `localhost` HTTP/WebSockets between UI and Python backend, always bind strictly to `127.0.0.1` and pass a random per-session secret token (or use Unix Domain Sockets / Named Pipes) so no external webpage or local process can talk to your IDE backend.
4. **Start with One Strong Theme & Clean Layout:** Polish the core editing loop (open → edit → save → run → debug) before adding plugins, AI features, or dozens of panels.
