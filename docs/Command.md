# PyForge Commands Reference

Quick reference for running, testing, benchmarking, and packaging **PyForge**.

---

## 1. Run PyForge in Browser Dev Mode

Start both the backend and frontend with a single command from the repo root (`./scripts/dev.sh` auto-syncs missing `backend/.venv` / `frontend/node_modules` and falls back to `npm` if `pnpm` is not installed):

```bash
./scripts/dev.sh
# or:
pnpm dev
```

*(Or start them in two separate terminals for separate logs:)*

```bash
# Terminal 1: Start the Python FastAPI Core Engine (default: http://127.0.0.1:8765)
# Handles file I/O, LSP (basedpyright), DAP (debugpy), PTY terminal, Git, Ruff, and plugins
uv run --directory backend pyforge-backend

# Terminal 2: Start the Vite React + CodeMirror 6 UI dev server (http://127.0.0.1:5173)
# Proxies /api and /ws requests to the backend
pnpm --dir frontend dev
```

Open `http://127.0.0.1:5173` in your browser and click **Open Folder** to open any local project.

---

## 2. Run & Build the Native Desktop App (Tauri v2)

```bash
# Launch the native Tauri v2 desktop window in dev mode
# Automatically finds a free port, generates a session token, and spawns pyforge-backend
pnpm --dir frontend tauri dev

# Build the standalone PyInstaller backend sidecar binary into src-tauri/binaries/
./scripts/build-sidecar.sh

# Build native desktop installers (.deb / .AppImage on Linux, .msi/.exe on Windows, .dmg on macOS)
# Runs check-desktop-deps.sh + build-sidecar.sh and bundles the sidecar via src-tauri/tauri.bundle.conf.json
./scripts/build-desktop.sh

# Fresh local Linux install: auto-generates local TAURI_SIGNING_PRIVATE_KEY in ~/.tauri/,
# builds the .deb package with signing enabled, and installs it via dpkg
./scripts/install-desktop.sh

# Clean reinstall / upgrade: deletes old local TAURI_SIGNING_PRIVATE_KEY, removes old py-forge,
# and re-runs ./scripts/install-desktop.sh to generate a new key, rebuild, and install
./scripts/reinstall-desktop.sh
```

---

## 3. Backend Lint, Tests & Performance Benchmarks

```bash
# Run Ruff linter across backend source, tests, and the performance benchmark script
uv run --directory backend ruff check . ../scripts/bench_perf.py

# Run Ruff linter across backend + built-in plugins
uv run --directory backend ruff check pyforge tests ../plugins

# Run the full backend pytest suite (API, LSP, DAP, PTY, Git, plugins, and stress/cleanup tests)
uv run --directory backend pytest -v

# Run only the performance, large-repo/large-file, and resource-cleanup tests
uv run --directory backend pytest tests/test_perf_stability.py -v

# Run the standalone performance benchmark suite:
# - SQLite WAL + PluginService + AppState startup timing
# - 5,000-file SearchService indexing & search
# - 75,000-line Python file read/write & Ruff check/format
# - EventHub bounded queue & PTY OS file-descriptor cleanup verification
uv run --directory backend python ../scripts/bench_perf.py
```

---

## 4. Frontend Typecheck, Tests & Production Build

```bash
# Run strict TypeScript type checking (no emit)
pnpm --dir frontend typecheck

# Run the Vitest unit and component test suite
pnpm --dir frontend test

# Build the code-split production bundle into frontend/dist/
pnpm --dir frontend build
```
