# PyForge `v1.7.0` — Next Plan & Docs Audit

> **Branch:** `feat/v1.7-coverage-docker-quickfix` (private/local-only)  
> **Base:** Synced with `main` (`ea21fe9`) + `Container` icon fix (`ff7e618`)

---

## 1. Docs Audit (`docs/` Files Status)

| File | Needs Update? | Why |
| :--- | :--- | :--- |
| `docs/build-log.md` | **Yes (Urgent)** | Contains an unresolved merge conflict (`<<<<<<< HEAD` ... `>>>>>>> main`) at lines 230–251, and needs today's fixes (`File` menu, 4-space indent, resizable drawer, `pnpm dev`) added. |
| `docs/Command.md` | **Yes** | Section 1 still only shows the two-terminal dev commands; add `pnpm dev` / `./scripts/dev.sh`. |
| `docs/user-guide.md` | **Yes** | Section 1 still only shows two-terminal dev commands; also mention the `File` dropdown, Explorer right-click menu, and resizable/maximizable bottom drawer. |
| `docs/roadmap.md` | No | Already lists `v1.7.0` items (Coverage Gutter Highlights, Docker/Compose Panel, Inline Quick-Fix Lightbulb). |
| `docs/install-pyforge.md` | No | Already updated on `main` (`ea21fe9`) with exact `PyForge_1.6.0_amd64.deb` path; update version string only when tagging `v1.7.0`. |
| `docs/teachcloud-pyforge.html` | Later (at release) | Ready for `v1.6.0` on `teachcloud.dev/pyforge`; update download links/version to `v1.7.0` only when releasing publicly. |
| `docs/architecture.md`, `docs/tech-stack.md`, `docs/desktop-build.md`, `docs/plugin-development.md`, `docs/building-pyforge.md` | No | Reference docs; update only if `v1.7.0` changes architecture or plugin APIs. |

---

## 2. Step-by-Step Plan (Do One by One)

### Step 1 — Clean Up & Update Development Docs
1. Resolve the `<<<<<<< HEAD` conflict in `docs/build-log.md` and record today's UI/editor/dev-script fixes.
2. Add `pnpm dev` / `./scripts/dev.sh` to `docs/Command.md` and `docs/user-guide.md`, plus document the `File` menu, Explorer right-click menu, and resizable bottom drawer.
3. Commit the `docs/` updates on `feat/v1.7-coverage-docker-quickfix`.

### Step 2 — End-to-End Manual Testing of `v1.7.0` Features (`pnpm dev`)
Start the local dev server with `pnpm dev` and test each `v1.7.0` feature in `http://127.0.0.1:5173`:
1. **Coverage Gutter Highlights (`coverageGutter.ts`):**
   - Open a Python project with `pytest` tests, run **Cov** in **Test Explorer**, and verify uncovered lines highlight in the editor gutter and clear/update cleanly when switching tabs or re-running.
2. **Docker / Compose Panel (`DockerPanel.tsx`, `/api/docker/*`):**
   - Open the **Docker** tab in the bottom drawer: verify container listing, start/stop/restart, log viewing, and `docker compose` actions.
   - Verify graceful empty/error state when Docker Desktop/daemon is stopped or not installed.
3. **Inline Ruff Quick-Fix Lightbulb (`ruffDiagnostics.ts`):**
   - Introduce a fixable Ruff issue (e.g., unused import `F401`) in a `.py` file, hover over the squiggle, click **`💡 Quick Fix`**, and verify the fix applies cleanly and keeps cursor/indentation intact.

### Step 3 — Polish & Edge-Case Fixes
1. Fix any UX bugs or edge cases discovered during Step 2 (for example: Docker daemon offline messages, coverage gutter refresh after editing a file, or Ruff quick-fix cursor position).
2. Add/expand frontend Vitest tests and backend `pytest` tests (`backend/tests/test_v17_features.py`) for any fixes made.
3. Re-run full verification:
   - `pnpm --dir frontend typecheck`
   - `pnpm --dir frontend test`
   - `pnpm --dir frontend build`
   - `uv run --directory backend ruff check pyforge tests ../plugins`
   - `uv run --directory backend pytest -v`

### Step 4 — Optional Local `v1.7.0` Desktop Build (Private)
1. Bump version to `1.7.0` in `backend/pyproject.toml`, `frontend/package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` (and sync `uv.lock` / `Cargo.lock`) on `feat/v1.7-coverage-docker-quickfix`.
2. Build the local `.deb` (`./scripts/build-sidecar.sh` + `tauri build --bundles deb ...`) and test the installed desktop app locally.

### Step 5 — Public Release (Only When You Decide to Publish `v1.7.0`)
1. Merge `feat/v1.7-coverage-docker-quickfix` into `main`.
2. Update `README.md`, `docs/install-pyforge.md`, and `docs/teachcloud-pyforge.html` for `v1.7.0`.
3. Tag `v1.7.0` and push `main` + tag to `origin` to trigger GitHub Releases.
