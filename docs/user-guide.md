# PyForge User Guide

Welcome to **PyForge** — a Python-first code editor & IDE built on a FastAPI core engine and a Minimal Forge React + CodeMirror 6 workbench.

---

## 1. Quick Start

### Prerequisites
- **Python 3.12+** and **`uv`**
- **Node.js 22+** and **`pnpm`** (`corepack enable pnpm`)
- **`git`** (optional, for the Git Workbench)

### Running Locally
Start both the Python Core Engine and Minimal Forge UI with a single command from the repo root:
```bash
pnpm dev
```
*(Or run them in two separate terminals:)*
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
| `Ctrl+Shift+F` | **Project-Wide Search & Replace** (case-sensitive, regex, per-file/bulk replace) |
| `Ctrl+Shift+G` | **Git Workbench** (Source Control sidebar) |
| `Ctrl+,` | **PyForge Settings** (Format-on-Save, Auto-Save, Font Size, Themes, Keymap Presets, LSPs, Updates & Crash Logs) |
| `Ctrl+S` | Save active file (runs Ruff Format-on-Save when enabled) |
| `Ctrl+Enter` | Run active `.py` file or selected Run Configuration |
| `Shift+Enter` | Run selected text, `# %%` cell, or current line in the **Live Python Scratchpad** |
| `` Ctrl+` `` | Toggle the **Integrated PTY Terminal** (`xterm.js`) |
| `F12` / `Ctrl+Click` | **Go to Definition** via LSP |
| `Shift+F12` | **Find All References** in Bottom Drawer |
| `F2` | **Rename Symbol** across workspace |
| `F9` | Toggle breakpoint on current line |
| `F5` / `Shift+F5` | Start or Continue Debugging / Stop Debugging |
| `Ctrl+Shift+F5` | **Restart Debugging** |
| `F10` | Debugger: Step Over |
| `F11` / `Shift+F11` | Debugger: Step Into / Step Out |

---

## 3. Core Workflows

### Smart Python Environment Ribbon & Packages Browser
Located in the bottom-left status bar next to the Git branch indicator. PyForge automatically discovers `uv`, `.venv`, `poetry`, `conda`, and system interpreters for the open workspace. Use the **Packages** tab in the popover—or open the dedicated **Python Packages** (`Package`) view in the left Activity Rail—to browse the **Library** catalog, filter installed packages, and **Install / Upgrade / Uninstall** packages (including `pip`) directly into the active environment. Switching environments immediately updates:
- **`basedpyright` LSP** type resolution and autocomplete
- **Run, Saved Run Configurations & `pytest` Test Explorer**
- **Visual Python Debugger (`debugpy`)**
- **Live Python Scratchpad** kernel
- New **Integrated PTY Terminals** (Linux/macOS `pty` & Windows `pywinpty`)

### Saved Run Configurations, `.env` Loader & `pytest` Test Explorer
- Click the **Run Configuration** dropdown or sliders button next to **Run** to save named profiles (`file`, `module`, or `pytest`), custom CLI args, working directory, and a `.env` file injected into both Run and Debug sessions.
- Open the **Test Explorer** (`FlaskConical`) in the Activity Rail to discover `pytest` tests, run all/file/single tests, inspect pass/fail/skip durations, click any failure to jump directly to the traceback line, or click **Cov** to view per-file **Pytest Line Coverage** and jump to uncovered lines.
- Open the **Database**, **API Tester**, or **Docker** tabs in the bottom drawer to inspect `.sqlite3`/`.db` or **PostgreSQL** databases (with `.env` / `docker-compose.yml` auto-discovery and CSV/JSON export), send HTTP requests to FastAPI/Flask/Django, or start/stop/view logs for Docker containers & Compose stacks.
- Use the **Stacks** tab in **Python Packages** to install curated **ML / AI**, **Database / ORM**, **DevOps / Cloud**, or **Web / Full-Stack** bundles into your `.venv` with one click, and click the **Book** icon in the left Activity Rail anytime to read **PyForge.md** & **User Guide** offline inside the IDE.
- Hover any fixable Ruff underline in Python to click **`💡 Quick Fix`**, and run **Cov** in Test Explorer to highlight uncovered lines directly in the editor.

### New Python Project Wizard
Click **New Project** on the welcome screen (or run **New Python Project Wizard...** in Command Forge) to create a new project folder with your choice of template (**Plain Python**, **FastAPI**, **Flask**, **Django**, **CLI (Typer)**, or **Data Science (Lab)**), automatic `.venv` creation, latest `pip` upgrade, framework package installation, generated `README.md` / `.gitignore` / `pyproject.toml`, and optional `git init` + GitHub repo creation (`gh`).

### Ruff Linting, Auto-Fix, Spell Check & Formatting
- Live wavy underlines (`amber` for warnings, `rose` for errors) appear as you type in `.py` files, with hover rule badges (`F401`, `E501`, etc.).
- Click **`Ruff: N`** in the status bar to browse and jump directly to problems, or click **Fix All (`N`)** (or run **Fix Auto-Fixable Issues in Active Python File** in Command Forge) to apply safe Ruff fixes automatically.
- Dotted blue underlines highlight spelling typos in Markdown prose and Python comments/docstrings (hover for **Use "..."** or **Ignore**, or toggle via **Spell Check: Enable / Disable** in Command Forge).
- Press `Ctrl+Shift+V` (or click **Preview** in the tab bar) on any `.md`/`.mdx` file to open a side-by-side **Markdown Live Preview** with clickable relative doc links.
- Use the **Breadcrumbs** bar above the editor to see your active Python `class` / `def`, press `Ctrl+G` to jump to any line, or click **Explain (AI)** on a failed run in the Run Console to analyze tracebacks with local Ollama or an API key.
- Toggle **`Fmt: On/Off`** in the status bar or **Settings (`Ctrl+,`)** for automatic Ruff formatting on save (or run **Fix All Auto-Fixable Issues in Workspace** via Command Forge).

### Visual Python Debugger (`debugpy`)
1. Click the left editor gutter (or press `F9`) to place a red breakpoint dot on any line.
2. Click **Debug** (`F5`) in the top bar. PyForge opens the Debug sidebar, highlights the paused line with an amber `▶`, and shows **Variables** (expandable Locals/Globals), **Watch / Evaluate**, **Call Stack**, and **Breakpoints**.

### Live Python Scratchpad (`Lab`)
- Click **`Lab`** in the top header (or press `Shift+Enter` on a selection or `# %%` cell in a `.py` file).
- Code executes in a persistent Python subprocess kernel — variables persist across cells and appear live in the **Kernel Vars** inspector on the right. Click **Reset Kernel** anytime for a clean slate.

### Git Workbench (`Ctrl+Shift+G`)
- Inspect changed & untracked files in **Source Control**, click any file to view its **Unified** or **Side-by-Side** diff, stage/unstage per file, per hunk (**Stage Hunk** / **Unstage Hunk**), or all at once, commit (`Ctrl+Enter`), **Pull / Push** with ahead/behind counts, view inline active-line **Git Blame**, browse **Recent Commits**, or switch/create branches from the status-bar **Branch Switcher**.
- Click the **Accounts** icon in the Source Control header to connect **GitHub** and/or **GitLab** (including self-hosted GitLab URLs) with a Personal Access Token, create remote repositories linked to `origin`, and enable **Auto-push to remote after commit** (**Commit & Push**).

### Settings, Keymap Presets & Session Restore (`Ctrl+,`)
- User preferences (Format-on-Save, Auto-Save + delay, Font Size, Dark/Light & Plugin Themes, **Preset Keymaps** for Default / VS Code / PyCharm / Vim, multi-language LSP servers, auto-update checks, and opt-in local crash reporting) and per-workspace sessions persist automatically in local SQLite.

### File Menu, Explorer Context Menu & Resizable Bottom Drawer
- Use the top-left **File** dropdown for **New File...**, **New Folder...**, **New Project...**, **Open Folder...**, **Save**, **Save All**, **Delete Active File...**, and **Close Tab**.
- Right-click any file or folder in the left **Explorer** to **New File Here...**, **New Folder Here...**, **Open**, **Rename...**, or **Delete...**.
- Drag the top edge of the bottom drawer (**Run Console**, **Scratchpad**, **Terminal**, **References**, **Database**, **API Tester**, **Docker**) up or down to resize it, or click the **Maximize / Restore** icon in the drawer header.
