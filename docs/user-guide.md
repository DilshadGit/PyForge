# PyForge User Guide

Welcome to **PyForge** — a Python-first code editor & IDE built on a FastAPI core engine and a Minimal Forge React + CodeMirror 6 workbench.

---

## 1. Quick Start

### Prerequisites
- **Python 3.12+** and **`uv`**
- **Node.js 22+** and **`pnpm`** (`corepack enable pnpm`)
- **`git`** (optional, for the Git Workbench)

### Running Locally
Start the Python Core Engine in terminal 1:
```bash
uv run --directory backend pyforge-backend
```
*(Optional: override the port with `PYFORGE_PORT=8766` if `8765` is busy.)*

Start the Minimal Forge UI in terminal 2:
```bash
pnpm --dir frontend dev
```
*(If using a custom backend port, pass `VITE_BACKEND_TARGET=http://127.0.0.1:8766`.)*

Open `http://127.0.0.1:5173`, click **Open Folder**, and enter the absolute path to any local Python project.

---

## 2. Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+P` | **Command Forge** — Quick-open any workspace file |
| `Ctrl+Shift+P` | **Command Forge** — Run editor, Git, Debug, Lab, or Plugin commands (or type `>` in `Ctrl+P`) |
| `Ctrl+Shift+F` | **Project-Wide Search** (case-sensitive & regex toggles) |
| `Ctrl+Shift+G` | **Git Workbench** (Source Control sidebar) |
| `Ctrl+,` | **PyForge Settings** (Format-on-Save, Auto-Save, Font Size, Light/Dark Theme) |
| `Ctrl+S` | Save active file (runs Ruff Format-on-Save when enabled) |
| `Ctrl+Enter` | Run active `.py` file in the Run Console |
| `Shift+Enter` | Run selected text, `# %%` cell, or current line in the **Live Python Scratchpad** |
| `` Ctrl+` `` | Toggle the **Integrated PTY Terminal** (`xterm.js`) |
| `F12` / `Ctrl+Click` | **Go to Definition** via `basedpyright` LSP |
| `F9` | Toggle breakpoint on current line |
| `F5` / `Shift+F5` | Start or Continue Debugging / Stop Debugging |
| `F10` | Debugger: Step Over |
| `F11` / `Shift+F11` | Debugger: Step Into / Step Out |

---

## 3. Core Workflows

### Smart Python Environment Ribbon
Located in the bottom-left status bar next to the Git branch indicator. PyForge automatically discovers `uv`, `.venv`, `poetry`, `conda`, and system interpreters for the open workspace. Switching environments immediately updates:
- **`basedpyright` LSP** type resolution and autocomplete
- **Run & `pytest` Console**
- **Visual Python Debugger (`debugpy`)**
- **Live Python Scratchpad** kernel
- New **Integrated PTY Terminals** (automatically activates `.venv` after `~/.bashrc`)

### Ruff Linting & Formatting
- Live wavy underlines (`amber` for warnings, `rose` for errors) appear as you type in `.py` files, with hover rule badges (`F401`, `E501`, etc.).
- Click **`Ruff: N`** in the status bar to browse and jump directly to problems.
- Toggle **`Fmt: On/Off`** in the status bar or **Settings (`Ctrl+,`)** for automatic Ruff formatting on save.

### Visual Python Debugger (`debugpy`)
1. Click the left editor gutter (or press `F9`) to place a red breakpoint dot on any line.
2. Click **Debug** (`F5`) in the top bar. PyForge opens the Debug sidebar, highlights the paused line with an amber `▶`, and shows **Variables** (expandable Locals/Globals), **Watch / Evaluate**, **Call Stack**, and **Breakpoints**.

### Live Python Scratchpad (`Lab`)
- Click **`Lab`** in the top header (or press `Shift+Enter` on a selection or `# %%` cell in a `.py` file).
- Code executes in a persistent Python subprocess kernel — variables persist across cells and appear live in the **Kernel Vars** inspector on the right. Click **Reset Kernel** anytime for a clean slate.

### Git Workbench (`Ctrl+Shift+G`)
- Inspect changed & untracked files in **Source Control**, click any file to view its unified diff, stage/unstage per file or all at once, write a commit message (`Ctrl+Enter`), browse **Recent Commits**, or switch/create branches from the status-bar **Branch Switcher**.

### Settings & Session Restore (`Ctrl+,`)
- User preferences (Format-on-Save, Auto-Save + delay, Font Size, Dark/Light Theme) and per-workspace sessions (open tabs, active tab, breakpoints, active sidebar & drawer state) persist automatically in local SQLite.
