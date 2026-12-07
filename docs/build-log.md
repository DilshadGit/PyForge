# PyForge — Step-by-Step Build Log & Branch History

A numbered, chronological index of every milestone and feature built in **PyForge** from initial commit to the current state, including the Git branch, commit message(s), and why certain steps were committed directly on `main`.

> **Note:** For detailed technical implementation notes, see [`building-pyforge.md`](./building-pyforge.md). For future planning, see [`roadmap.md`](./roadmap.md).

---

1. **Walking Skeleton (`v0.1` Core Engine & Minimal Forge UI)**
   - **Branch:** `main` — *Done directly on `main` because this was the initial repository bootstrap establishing the monorepo structure (`backend/`, `frontend/`, `docs/`).*
   - **Commit:** feat: initialize PyForge v0.1 walking skeleton
   - **Contents:** FastAPI lifespan & token auth, SQLite recent workspaces, path-safe File Explorer, `watchfiles` WebSocket events, Python Environment Detector, CodeMirror 6 multi-tab editor, and live Run / `pytest` console.

2. **Editor Productivity (Ruff Lint/Format, Project Search & Command Forge)**
   - **Branch:** `milestone_2_editor_productivity`
   - **Commits:**
     - feat: add Ruff lint/format, Project Search, and Command Forge
     - feat: build PyForge v0.1 core workbench and Milestone 2 editor productivity
   - **Contents:** `/api/ruff/check` & `/api/ruff/format`, inline wavy lint squiggles, Problems popover, Format-on-Save, `Ctrl+Shift+F` project-wide search (`ripgrep` + Python fallback), and `Ctrl+P` / `Ctrl+Shift+P` Command Forge palette.

3. **Python Intelligence (`basedpyright` LSP)**
   - **Branch:** `milestone_3_python_intelligence`
   - **Commit:** feat: add basedpyright Python LSP intelligence (autocomplete, hover, go-to-definition)
   - **Contents:** `LspManager` stdio/JSON-RPC bridge (`WS /ws/lsp/python`), `PythonLspClient` document sync, `.`-triggered type-aware autocomplete, Markdown hover cards, and `F12` / `Ctrl+Click` cross-file Go to Definition.

4. **Integrated PTY Terminal**
   - **Branch:** `milestone_4_integrated_pty_terminal`
   - **Commit:** PyForge Progress Summary (v0.1 -> Milestone 4): Walking Skeleton, Editor Productivity, Python Intelligence, and Integrated PTY Terminal
   - **Contents:** Linux `pty` + `SIGWINCH` session manager (`WS /ws/terminal/{term_id}`) with automatic `.venv` activation after `~/.bashrc`, streamed to `xterm.js` in the persistent Bottom Drawer (`` Ctrl+` ``).

5. **Visual Python Debugger (`debugpy` DAP)**
   - **Branch:** `milestone_5_visual_python_debugger`
   - **Commit:** feat: add visual Python debugger with debugpy (DAP), breakpoints, stepping, and variable inspector
   - **Contents:** `DapManager` driving `debugpy.adapter`, clickable gutter breakpoints (`F9`), paused execution highlight (`▶`), stepping (`F5`/`F10`/`F11`/`Shift+F5`), Call Stack, Locals/Globals inspector, and Watch/Evaluate console.

6. **Git Workbench**
   - **Branch:** `milestone_6_git_workbench`
   - **Commit:** feat: add Git Workbench (Source Control sidebar, Unified Diff Viewer, and Branch Switcher)
   - **Contents:** Git service (`status`, `diff`, `add`/`reset`, `commit`, `log`, `checkout`), Source Control sidebar (`Ctrl+Shift+G`), Unified Diff Viewer, Recent Commits, and status-bar Branch Switcher.

7. **Python Plugin System & Live Scratchpad**
   - **Branch:** `milestone_7_python_plugin_system`
   - **Commit:** feat: add Python Plugin System (SDK, host, 3 reference plugins) and Live Python Scratchpad
   - **Contents:** Versioned `pyforge.plugin_sdk` (`v1.0`), `plugin.toml` manifest discovery (`plugins/` & `.pyforge/plugins/`), SQLite enable/disable lifecycle, 3 reference plugins (`todo-scanner`, `sqlite-inspector`, `python-metrics`), and Live Python Scratchpad (`Shift+Enter` `# %%` cell runner).

8. **CI, Settings, Session Restore, Bundle Splitting & Core Docs**
   - **Branch:** `main` — *Done directly on `main` to stabilize CI, production bundle splitting, and core documentation across the merged `v0.x` baseline before starting Phase 8.*
   - **Commit:** feat: add GitHub Actions CI, SQLite settings & session restore, Vite code-splitting, and docs
   - **Contents:** GitHub Actions CI (`.github/workflows/ci.yml`), SQLite-backed `SettingsModal` (`Ctrl+,`), per-workspace session restore, Vite `manualChunks` splitting, `user-guide.md`, `plugin-development.md`, and `README.md`.

9. **Tauri v2 Native Desktop Shell**
   - **Branch:** `phase_8_tauri_v2_native_desktop_shell`
   - **Commits:**
     - feat: scaffold Tauri v2 native desktop shell with managed Python backend sidecar
     - chore(tauri): lock Cargo dependencies and mark Tauri v2 shell verified in roadmap
   - **Contents:** `src-tauri/` Rust shell, `SidecarManager` (dynamic port, 32-byte session token, `/api/health` polling, clean exit), native folder picker bridge (`tauriBridge.ts`), and `Cargo.lock`.

10. **Find All References & Rename Symbol**
    - **Branch:** `feat/lsp-references-rename`
    - **Commit:** feat(lsp): add Find All References (Shift+F12) and Rename Symbol (F2) UI
    - **Contents:** LSP `references` (`Shift+F12` + Bottom Drawer References tab) and `prepareRename` / `rename` (`F2` + `RenameSymbolModal` applying multi-file `WorkspaceEdit`s).

11. **Project-Wide Search & Replace**
    - **Branch:** `feat/project-search-replace`
    - **Commit:** feat(search): add project-wide Search & Replace and Building PyForge book
    - **Contents:** `POST /api/search/replace` (`SearchService.replace_all()`) with literal/regex & path-scoping support, collapsible Replace UI in `SearchPanel.tsx`, and initial `docs/building-pyforge.md`.

12. **Split Editor Views**
    - **Branch:** `feat/split-editor-views`
    - **Commit:** feat(editor): add side-by-side and stacked split editor views
    - **Contents:** Side-by-side (`horizontal`) and stacked (`vertical`) split panes in `App.tsx` sharing synchronized `tabs` buffer state, plus Command Forge split commands.

13. **Conditional Breakpoints, Logpoints & Debug Restart**
    - **Branch:** `feat/debug-conditions-restart`
    - **Commit:** feat(debug): add conditional breakpoints, logpoints, and Debug Restart (Ctrl+Shift+F5)
    - **Contents:** `DebugBreakpointSpec` (`condition`, `log_message`) forwarded to `debugpy`, inline condition/logpoint editor in `DebugPanel.tsx`, and Debug Restart (`Ctrl+Shift+F5`).

14. **Multi-Language LSP Configuration UI**
    - **Branch:** `feat/multi-lang-lsp-config`
    - **Commit:** feat(lsp): add multi-language LSP configuration UI and dynamic server management
    - **Contents:** `lsp_servers` SQLite table with presets (`python`, `typescript`, `rust`, `go`, `cpp`), generalized `LspManager` & `PythonLspClient(language)`, and Language Servers management section in `SettingsModal.tsx`.

15. **Cross-Platform Sidecar Packaging**
    - **Branch:** `feat/sidecar-packaging`
    - **Commit:** feat(packaging): add standalone Python sidecar build and Tauri externalBin config
    - **Contents:** `backend/pyforge_sidecar.py`, `scripts/build-sidecar.sh` (PyInstaller `--onefile`), `scripts/build-desktop.sh`, and `src-tauri/tauri.bundle.conf.json` (`externalBin`).

16. **Performance & Stability Audit**
    - **Branch:** `feat/perf-stability-audit`
    - **Commit:** perf(core): complete performance & stability audit across backend and frontend
    - **Contents:** SQLite `WAL` mode, bounded histories & session pruning (`RunService`, `DapManager`, `PtyService`, `LspSession`), `MAX_RUN_CHUNKS = 2000` ring buffer & `CodeEditor` large-file optimization, `scripts/bench_perf.py`, and `backend/tests/test_perf_stability.py`.

17. **Commands Reference Guide (`docs/Command.md`)**
    - **Branch:** `main` — *Done directly on `main` as a standalone documentation-only commit with no code or runtime risk.*
    - **Commit:** Create commands file to check how it working and testing.
    - **Contents:** `docs/Command.md` documenting dev mode, Tauri desktop, packaging, and test/benchmark commands.

18. **Auto-Update & Opt-In Crash Reporting**
    - **Branch:** `main` — *Done directly on `main` as the final Phase 8 checklist item before tagging `v1.0.0`.*
    - **Commit:** feat(diagnostics): add opt-in crash reporting and GitHub update checks
    - **Contents:** Opt-in `crashes.jsonl` logging (`CrashLogService`), GitHub Releases `UpdateCheckService`, `/api/diagnostics/crashes` & `/api/updates/check`, React `ErrorBoundary`, status-bar update badge, and Settings UI controls.

19. **`v1.0.0` Desktop Release & Installer Build**
    - **Branch:** `main` (tag `v1.0.0`) — *Done directly on `main` as a release-preparation and version-bump commit to tag `v1.0.0`.*
    - **Commit:** chore(release): prepare PyForge v1.0.0 desktop installers
    - **Contents:** Version bump to `1.0.0` across backend/frontend/Tauri, `build-desktop.sh` CWD fix, built & smoke-tested `PyForge_1.0.0_amd64.deb` (`33M`) and `PyForge_1.0.0_amd64.AppImage` (`110M`).

20. **Structured `pytest` Test Explorer (`v1.1`)**
    - **Branch:** `main` — *Done directly on `main` as a self-contained `v1.1` feature addition.*
    - **Commit:** feat(tests): add structured pytest Test Explorer with jump-to-traceback
    - **Contents:** `TestExplorerService` (`pytest --collect-only -q` + `--junitxml`), `GET /api/tests/discover`, `POST /api/tests/run`, `TestExplorerPanel.tsx`, and Activity Rail **Tests** tab with jump-to-traceback.

21. **Saved Run Configurations & `.env` Loader (`v1.1`)**
    - **Branch:** `main` — *Done directly on `main` as a self-contained `v1.1` workflow upgrade.*
    - **Commit:** feat(runner): add saved Run Configurations, .env loader, and build-log.md
    - **Contents:** `env_loader.py` (`parse_dotenv` + `load_workspace_env`), `run_configs` SQLite table, `.env` injection in `RunService` & `DapManager`, `/api/run/configs` CRUD endpoints, `RunConfigModal.tsx`, and top-bar Run Configuration selector.

22. **Git Pull/Push & Hunk Staging (`v1.2`)**
    - **Branch:** `feat/git-pull-push-hunks`
    - **Commit:** feat(git): add Git Pull/Push, hunk staging, and harden TestExplorerService
    - **Contents:** `POST /api/git/pull`, `POST /api/git/push`, `POST /api/git/stage-hunk` (`git apply --cached`), Pull/Push buttons with ahead/behind counts in `GitPanel.tsx`, per-hunk **Stage Hunk** / **Unstage Hunk** buttons in `DiffViewer.tsx`, and hardened `TestExplorerService`.

23. **TOML / YAML / JS / TS Syntax Highlighting (`v1.2`)**
    - **Branch:** `feat/editor-extra-langs`
    - **Commit:** feat(editor): add TOML, YAML, JavaScript, and TypeScript syntax highlighting
    - **Contents:** Installed `@codemirror/lang-javascript`, `@codemirror/lang-yaml`, and `@codemirror/legacy-modes` (`toml` via `StreamLanguage`), wired `.toml`, `.yaml`/`.yml`, `.js`/`.jsx`/`.mjs`/`.cjs`, and `.ts`/`.tsx`/`.mts`/`.cts` into `CodeEditor.tsx`, `languageLabel()` in `App.tsx`, and `vendor-codemirror-langs` in `vite.config.ts`.

24. **Inline Git Blame & Side-by-Side Diff (`v1.3`)**
    - **Branch:** `feat/git-blame-diff`
    - **Commit:** feat(git): add inline Git Blame and Side-by-Side Diff Viewer
    - **Contents:** `GET /api/git/blame` (`GitService.blame()` parsing `--line-porcelain`), `gitBlame.ts` CodeMirror 6 active-line inline blame widget, **Unified / Side-by-Side** toggle in `DiffViewer.tsx`, and `test_git_blame_returns_author_and_summary` in `test_git_sync_hunks.py`.

25. **Environment Package Viewer & Installer (`v1.3`)**
    - **Branch:** `feat/env-packages`
    - **Commit:** feat(envs): add active Python Environment Package Viewer and installer
    - **Contents:** `EnvironmentService.list_packages()` (via `importlib.metadata`) & `install_package()` (`pip` with `uv pip` fallback & PEP 508 spec validation), `GET /api/envs/packages`, `POST /api/envs/install`, `test_env_packages.py`, and **Interpreters / Packages** tabs with filter & install input in `EnvRibbon.tsx`.

26. **Preset Keymaps (Default / VS Code / PyCharm / Vim) (`v1.3`)**
    - **Branch:** `feat/keymaps`
    - **Commit:** feat(editor): add Preset Keymaps (Default, VS Code, PyCharm, Vim) and commit history
    - **Contents:** `keymap_preset` setting (`"default" | "vscode" | "pycharm" | "vim"`) in `UserSettings`, `@replit/codemirror-vim` (`^6.4.0`), `keymaps.ts` CodeMirror 6 `Compartment` bindings, and Keymap Preset selector in `SettingsModal.tsx`.

27. **Plugin Archive/URL Installer & Status-Bar Widgets (`v1.3`)**
    - **Branch:** `feat/plugin-installer-widgets`
    - **Commit:** feat(plugins): add workspace plugin zip/URL installer and status-bar widgets
    - **Contents:** `PluginService.install_from_archive()` (zip-slip safe extraction from local `.zip` or HTTP/HTTPS URL), `uninstall_workspace_plugin()`, `PluginStatusWidget` (`get_status_widget(ctx)` SDK hook), `/api/plugins/install`, `/api/plugins/{id}`, `/api/plugins/widgets`, `PluginsPanel.tsx` installer/uninstall UI, and Status Bar widget rendering.

28. **HTML & CSS Syntax Highlighting (`v1.3`)**
    - **Branch:** `feat/html-css-langs`
    - **Commit:** feat(editor): add HTML and CSS syntax highlighting in CodeMirror 6
    - **Contents:** Installed `@codemirror/lang-html` (`^6.4.12`) and `@codemirror/lang-css` (`^6.3.1`), wired `.html`/`.htm` and `.css` into `languageForPath()` in `CodeEditor.tsx` and `languageLabel()` in `App.tsx`.

29. **Plugin Editor Lifecycle Hooks & Custom Themes (`v1.3`)**
    - **Branch:** `feat/plugin-hooks-themes`
    - **Commit:** feat(plugins): add on_file_open/on_file_save lifecycle hooks and custom plugin themes
    - **Contents:** `PluginTheme` in `plugin_sdk.py`, `GET /api/plugins/themes`, `POST /api/plugins/events`, `PluginService.list_themes()` & `dispatch_lifecycle_event()`, custom plugin themes in `SettingsModal.tsx`, and `file_open`/`file_save` hook dispatch in `App.tsx`.

30. **Windows `pywinpty` Terminal Backend (`v1.3`)**
    - **Branch:** `feat/windows-pywinpty`
    - **Commit:** feat(terminal): add cross-platform Windows pywinpty backend support
    - **Contents:** Platform-conditioned `pywinpty` dependency (`sys_platform == 'win32'`) in `pyproject.toml` / `uv.lock`, `_start_windows()` & `_win_read_loop()` in `PtyService`, Windows `write()` / `resize()` / `close()` support, and `test_pty_cross_platform.py`.

31. **`v1.3.0` Docs Refresh & Automated Cross-Platform Release Workflow (`v1.3.0`)**
    - **Branch:** `chore/release-v1.3.0`
    - **Commit:** chore(release): update docs for v1.3.0 and add GitHub Release workflow
    - **Contents:** Updated `README.md` & `docs/user-guide.md` for all `v1.1`–`v1.3` features, created `docs/install-pyforge.md` (Linux, Windows, macOS), bumped versions to `1.3.0` across backend/frontend/Tauri (`uv.lock` synced), and added `.github/workflows/release.yml` for automated Linux, Windows, and macOS Tauri + sidecar releases on `v*` tags.

32. **Ruff Auto-Fix & Linux Desktop Rendering Fix (`v1.3.0+`)**
    - **Branch:** `feat/ruff-autofix` (merged to `main`)
    - **Commit:** `feat(ruff): add automatic Ruff lint fix endpoint and Fix All UI`
    - **Contents:** Set `WEBKIT_DISABLE_DMABUF_RENDERER=1` in `src-tauri/src/main.rs` and fixed circular Rollup chunks in `frontend/vite.config.ts`; added `POST /api/ruff/fix` (`RuffService.fix_code()`), **Fix All** button in `ProblemsPopover.tsx`, Command Forge action, and local `.deb` upgrade instructions in `docs/install-pyforge.md`.

33. **In-App 1-Click Desktop Upgrade (`v1.3.0+`)**
    - **Branch:** `feat/in-app-updater` (merged to `main`)
    - **Commit:** `feat(updater): add in-app 1-click desktop upgrade via tauri-plugin-updater`
    - **Contents:** Registered `tauri-plugin-updater` & `tauri-plugin-process`, configured signed updater artifacts & `latest.json` endpoint in `src-tauri/tauri.conf.json`, updated `.github/workflows/release.yml` for `TAURI_SIGNING_PRIVATE_KEY`, and added `installTauriUpdate()` + **Upgrade & Restart** UI in `SettingsModal.tsx`.

34. **New Python Project Wizard (`v1.4.0`)**
    - **Branch:** `feat/new-project-wizard` (merged to `main` at `8b2d8c1`)
    - **Commit:** `feat(workspace): add New Python Project Wizard with frameworks, venv, and Git/GitHub setup`
    - **Contents:** Added `ProjectScaffoldService` (`GET /api/workspace/templates`, `POST /api/workspace/create`) with 6 templates (Plain Python, FastAPI, Flask, Django, CLI Typer, Data Science), auto `.venv` + latest `pip` + package install, `README.md`/`.gitignore`/`pyproject.toml`, Git/GitHub CLI setup, and `NewProjectModal.tsx`.

35. **Python Packages Browser (`v1.4.0`)**
    - **Branch:** `feat/packages-browser` (merged to `main` at `53dc91f`)
    - **Commit:** `feat(envs): add Python Packages Browser and update study docs`
    - **Contents:** Added `CatalogPackageInfo`, `_POPULAR_PACKAGES`, `EnvironmentService.list_catalog()`, shared `_run_pip_action()`, `upgrade_package()`, `uninstall_package()`, `GET /api/envs/catalog`, `POST /api/envs/upgrade`, `POST /api/envs/uninstall`, `test_env_packages.py` coverage, and `PackagesPanel.tsx` (**Library** & **Installed** tabs, search, custom `pip install`, 1-click Install / Upgrade / Uninstall) in the Activity Rail.

36. **Direct In-App Upgrade Button & Run Error Alert Banners (`v1.4.0`)**
    - **Branch:** `feat/upgrade-button-alerts` (merged to `main`)
    - **Commit:** `feat(ui): add direct status-bar upgrade button and Run Console error alert banners`
    - **Contents:** Made the status-bar `Upgrade to vX.Y.Z` badge trigger 1-click `handleInstallUpdate()` with live download progress, added `Check for Updates` / `Upgrade & Restart PyForge` Command Forge commands, and added `extractRunErrorSummary()` + `RunErrorAlert` banners in `RunConsole.tsx` / `BottomDrawer.tsx`.

37. **Markdown & Python Comment/Docstring Spell Check (`v1.4.0`)**
    - **Branch:** `feat/spell-check` (merged to `main` at `325039f`)
    - **Commit:** `feat(editor): add spell check for Markdown and Python comments/docstrings`
    - **Contents:** Added CodeMirror 6 `spellCheck.ts` (`createSpellCheckExtension`, `findMarkdownSpellingIssues`, `isKnownWord`, `localStorage` custom Ignore dictionary, typo suggestions), `.cm-forge-spell` dotted underline styling, `Compartment` toggle + Command Forge **Spell Check: Enable / Disable** action, and `spellCheck.test.ts`.

38. **`v1.4.0` Release Preparation (`v1.4.0`)**
    - **Branch:** `chore/release-v1.4.0` (merged to `main` at `0683c93`, `tag: v1.4.0`)
    - **Contents:** Bumped versions to `1.4.0` across `backend/`, `frontend/`, and `src-tauri/` (`uv.lock` & `Cargo.lock` synced), aligned `@tauri-apps/api` (`2.13.0`) & `@tauri-apps/plugin-dialog` (`2.9.0`), set `chunkSizeWarningLimit: 700`, updated `README.md`, and verified full backend/frontend/Rust checks.

39. **Markdown Live Preview (`v1.5.0`)**
    - **Branch:** `feat/markdown-preview`
    - **Contents:** Created safe React-rendered `MarkdownPreview.tsx` (headings, fenced code blocks, tables, task lists, blockquotes, inline formatting, and clickable relative `.md` links that open inside PyForge), wired `Ctrl+Shift+V`, tab-bar **Preview** button, and Command Forge action in `App.tsx`, and added `MarkdownPreview.test.tsx`.

40. **Editor Breadcrumbs, Go-to-Line, Workspace Ruff Fix, `requirements.txt` Export & AI Traceback Explainer (`v1.5.0`)**
    - **Branch:** `feat/markdown-preview` (merged to `main` at `87c7879`)
    - **Commit:** `feat(v1.5): add Markdown Preview, Breadcrumbs, Ctrl+G, Workspace Ruff Fix, requirements.txt Export, and AI Explainer`
    - **Contents:** Added `EditorBreadcrumbs.tsx` (`extractPythonSymbolTrail` + `Ctrl+G` Go-to-Line modal + `EditorBreadcrumbs.test.ts`); added `POST /api/ruff/workspace-check`, `POST /api/ruff/workspace-fix`, `POST /api/envs/export-requirements` (+ Export button in `PackagesPanel.tsx`), and `POST /api/ai/explain` (`ai_service.py` for local Ollama / OpenAI-compatible APIs + **Explain (AI)** button in `RunErrorAlert` & `AiExplainModal.tsx`), with backend tests in `test_v15_features.py`.

41. **`v1.5.0` Release Preparation (`v1.5.0`)**
    - **Branch:** `chore/release-v1.5.0` (merged to `main`, `tag: v1.5.0`)
    - **Contents:** Bumped versions to `1.5.0` across `backend/`, `frontend/`, and `src-tauri/` (`uv.lock` & `Cargo.lock` synced), updated `README.md` with `v1.5.0` highlights, and verified full backend/frontend/Rust checks.

42. **SQLite Database Viewer, HTTP API Tester & Pytest Coverage View (`v1.6.0`)**
    - **Branch:** `feat/v1.6-web-db-coverage` (merged to `main`)
    - **Commit:** `feat(v1.6): add SQLite Database Viewer, HTTP API Tester, and Pytest Coverage View`
    - **Contents:** Added `DbService` (`/api/db/files`, `/api/db/tables`, read-only `/api/db/query`) + `DatabasePanel.tsx`, `http_client_service.py` (`/api/http/request`) + `HttpTesterPanel.tsx` in `BottomDrawer.tsx`, `TestExplorerService.run_coverage()` (`/api/tests/coverage` via built-in `trace`) + coverage bars in `TestExplorerPanel.tsx`, and `test_v16_features.py`.

43. **`v1.6.0` Release Preparation (`v1.6.0`)**
    - **Branch:** `chore/release-v1.6.0` (merged to `main` at `a02f91c`, `tag: v1.6.0`)
    - **Contents:** Bumped versions to `1.6.0` across `backend/`, `frontend/`, and `src-tauri/` (`uv.lock` & `Cargo.lock` synced), updated `README.md` with `v1.6.0` highlights, and verified full backend/frontend/Rust checks.

44. **Coverage Gutter Highlights, Docker / Compose Panel & Inline Ruff Quick-Fix (`v1.7.0`)**
    - **Branch:** `feat/v1.7-coverage-docker-quickfix`
    - **Contents:** Added `coverageGutter.ts` (`setCoverageMissingLinesEffect` + `.cm-forge-cov-missing`), `createRuffDiagnosticsExtension(onQuickFix)` with inline `💡 Quick Fix` button in Ruff hover tooltips, `docker_service.py` + `docker_api.py` (`/api/docker/status`, `/api/docker/container/...`, `/api/docker/compose/...`) + `DockerPanel.tsx` in `BottomDrawer.tsx`, and `test_v17_features.py`.

45. **UI, Editor & Dev-Workflow Polish (`main` + `feat/v1.7-coverage-docker-quickfix`)**
    - **Commits:** `ba61f69`, `802cd8c`, `ea21fe9`, `3022c93` (on `main`), `ff7e618` (on `feat/v1.7-coverage-docker-quickfix`)
    - **Contents:** Added top-bar **File** dropdown (`App.tsx`) and Explorer right-click context menu (`FileExplorer.tsx`), configured 4-space Python indentation + `indentWithTab` + cursor preservation (`CodeEditor.tsx`), skipped `ruff format` during background Auto-Save, added drag-to-resize handle + Maximize/Restore button (`BottomDrawer.tsx`), added single-command `pnpm dev` (`package.json`, `scripts/dev.sh`), forced dark `color-scheme` on `<select>` controls (`index.css`, `App.tsx`), and fixed missing `Container` icon import in `BottomDrawer.tsx`.

46. **GitHub & GitLab Account Linking, Auto-Push & Remote Repo Creation (`v1.8.0`)**
    - **Branch:** `feat/git-accounts-github-gitlab` (merged to `main` at `77e0182`)
    - **Contents:** Added `git_accounts` table in `StateStore` (`store.py`), `GitAccountsService` (`git_accounts_service.py`) with PAT verification against GitHub/GitLab APIs, remote repo creation (`POST /api/git/accounts/create-repo`), and short-lived `GIT_ASKPASS` env injection for `git pull` / `git push`; added `GitAccountsModal.tsx`, `GitProviderIcon.tsx`, and **Auto-push** (`Commit & Push`) in `GitPanel.tsx` + `test_git_accounts.py`.

47. **`v1.8.0` Release Preparation & Documentation Sync (`v1.8.0`)**
    - **Commit:** `ceb444e` (`tag: v1.8.0` on `main`)
    - **Contents:** Bumped versions to `1.8.0` across `backend/`, `frontend/`, and `src-tauri/`, updated `README.md`, `docs/install-pyforge.md`, `docs/teachcloud-pyforge.html`, `docs/PyForge.md`, `docs/roadmap.md`, and `docs/building-pyforge.md`, and verified all 40 backend tests + 17 frontend tests.

48. **SQL/DevOps Modes, PostgreSQL Viewer, Stack Presets, Lab Rich Output & Built-in Docs (`v1.9.0`)**
    - **Branch:** `feat/v1.9-sql-postgres`
    - **Contents:** Added `@codemirror/lang-sql` + Shell/Dockerfile/INI modes (`CodeEditor.tsx`), PostgreSQL viewer + `db_connections` + `.env`/`docker-compose.yml` discovery + CSV/JSON export (`db_service.py`, `api/db.py`, `DatabasePanel.tsx`), 1-click ML/Database/DevOps/Web stack presets + `ml`/`postgres-api` project templates (`env_service.py`, `PackagesPanel.tsx`), DataFrame & Matplotlib inline rendering (`scratchpad_service.py`, `ScratchpadPanel.tsx`), `GET /api/health/tools` (`SettingsModal.tsx`), `.env` pre-commit guard (`GitPanel.tsx`), and offline `DocsBookModal.tsx` (`PyForge.md` + `user-guide.md`).

---

## Where We Stopped (`v1.9.0` Released)

- **Public `main` (`v1.9.0`):**
  - [x] Merged `feat/v1.9-sql-postgres` into `main` and tagged **`v1.9.0`**.
  - [x] Verified full test & lint suite: `44/44` backend `pytest` tests, `ruff check`, `tsc -b --noEmit`, `18/18` frontend `vitest` tests, and `vite build`.
