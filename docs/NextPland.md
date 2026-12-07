# PyForge `v1.7.0` — Next Plan & Docs Audit

> **Branch:** `feat/v1.7-coverage-docker-quickfix` (private/local-only)  
> **Base:** Synced with `main` (`ea21fe9`) + `Container` icon fix (`ff7e618`)

---

## 1. Docs Audit (`docs/` Files Status)

| File | Needs Update? | Why |
| :--- | :--- | :--- |
| `docs/build-log.md` | **Yes (Urgent)** | Contains an unresolved merge conflict (`<<<<<<< HEAD` ... `>>>>>>> main`) at lines 230–251, and needs today's fixes (`File` menu, 4-space indent, resizable drawer, `pnpm dev`) added. |
| `docs/Command.md` | **Done** | Added `pnpm dev` / `./scripts/dev.sh` to Section 1. |
| `docs/user-guide.md` | **Done** | Added `pnpm dev`, `File` dropdown, Explorer right-click menu, and resizable bottom drawer. |
| `docs/roadmap.md` | No | Already lists `v1.7.0` items (Coverage Gutter Highlights, Docker/Compose Panel, Inline Quick-Fix Lightbulb). |
| `docs/install-pyforge.md` | No | Already updated on `main` (`ea21fe9`) with exact `PyForge_1.6.0_amd64.deb` path; update version string only when tagging `v1.7.0`. |
| `docs/teachcloud-pyforge.html` | Later (at release) | Ready for `v1.6.0` on `teachcloud.dev/pyforge`; update download links/version to `v1.7.0` only when releasing publicly. |
| `docs/architecture.md`, `docs/tech-stack.md`, `docs/desktop-build.md`, `docs/plugin-development.md`, `docs/building-pyforge.md` | No | Reference docs; update only if `v1.7.0` changes architecture or plugin APIs. |

---

## 2. Step-by-Step Plan (Do One by One)

### Step 1 — Clean Up & Update Development Docs ✅
1. [x] Resolved the `<<<<<<< HEAD` conflict in `docs/build-log.md` and recorded UI/editor/dev-script fixes.
2. [x] Added `pnpm dev` / `./scripts/dev.sh` to `docs/Command.md` and `docs/user-guide.md`, and documented the `File` menu, Explorer right-click menu, and resizable bottom drawer.

### Step 2 — End-to-End Verification of `v1.7.0` Features ✅
1. [x] Verified **Coverage Gutter Highlights** (`coverageGutter.ts`, wired to both primary & secondary split panes, `coverageGutter.test.ts`).
2. [x] Verified **Docker / Compose Panel** (`DockerPanel.tsx`, `/api/docker/*`, missing-CLI & missing-compose edge cases).
3. [x] Verified **Inline Ruff Quick-Fix Lightbulb** (`ruffDiagnostics.ts` with `hideOnChange: true`, pane-specific `handleFixActive`).

### Step 3 — Polish & Edge-Case Fixes ✅
1. [x] Fixed split-pane quick-fix targeting, tooltip auto-close, and added `coverageGutter.test.ts` + Docker edge-case tests in `test_v17_features.py`.
2. [x] Full verification green: `tsc -b --noEmit`, `vitest run` (6 files, 17 tests), `vite build`, `ruff check`, and `pytest` (39 passed).

### Step 4 — Local `v1.7.0` Desktop Build (Private) ✅
1. [x] Bumped version to `1.7.0` across `backend/`, `frontend/`, and `src-tauri/` (`f803c50`), synced `uv.lock` & `Cargo.lock`.
2. [x] Built `src-tauri/target/release/bundle/deb/PyForge_1.7.0_amd64.deb` (`33.88 MiB`).

### Step 5 — Public Release ✅
1. [x] Merged `feat/v1.7-coverage-docker-quickfix` into `main`.
2. [x] Updated `README.md`, `docs/install-pyforge.md`, and `docs/teachcloud-pyforge.html` for `v1.7.0`.
3. [x] Tagged `v1.7.0` and pushed `main` + tag to `origin` to trigger GitHub Releases.

---

### Step 6 — `v1.8.0` GitHub & GitLab Account Integration (`feat/git-accounts-github-gitlab`)
1. [x] **Backend (`git_accounts_service.py`, `api/git.py`, `store.py`):**
   - Added `/api/git/accounts`, `/api/git/accounts/connect`, `/api/git/accounts/{provider}`, and `/api/git/accounts/create-repo`.
   - Stored tokens in `pyforge.sqlite3` (`git_accounts` table) and wired short-lived `GIT_ASKPASS` auth into `git pull` and `git push`.
   - Verified with `backend/tests/test_git_accounts.py` (40 backend tests passing).
2. [x] **Frontend (`GitAccountsModal.tsx`, `GitProviderIcon.tsx`, `GitPanel.tsx`, `App.tsx`):**
   - Added **Accounts** (`GitHub` / `GitLab` icons) modal in Source Control to connect/disconnect GitHub & GitLab (including self-hosted GitLab URLs) and create + link remote repositories.
   - Added **Auto-push to remote after commit** (**Commit & Push**) in Source Control.
   - Updated `docs/roadmap.md`, `docs/build-log.md`, `docs/user-guide.md`, and `docs/NextPland.md`.
3. [ ] **Manual Test in `pnpm dev`:**
   - Open Source Control → **Accounts**, connect a GitHub or GitLab token, create/link a repo, stage a change, and test **Commit & Push**.
4. [ ] **Release `v1.8.0` (when ready):**
   - Merge `feat/git-accounts-github-gitlab` into `main`, update `docs/roadmap.md`, `docs/build-log.md`, `docs/user-guide.md`, `README.md`, bump to `1.8.0`, and tag `v1.8.0`.
