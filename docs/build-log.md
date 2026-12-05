# PyForge — Step-by-Step Build Log & Branch History

A numbered, chronological index of every milestone and feature built in **PyForge** from initial commit to the current state, including the Git branch, exact commit message(s), and why certain steps were committed directly on `main`.

> **Note:** For detailed technical implementation notes, see [`building-pyforge.md`](./building-pyforge.md). For future planning, see [`roadmap.md`](./roadmap.md).

---

1. **Walking Skeleton (`v0.1` Core Engine & Minimal Forge UI)**
   - **Branch:** `main` — *Done directly on `main` because this was the initial repository bootstrap establishing the monorepo structure (`backend/`, `frontend/`, `docs/`).*
   - **Commit:** `270ce41` — `feat: initialize PyForge v0.1 walking skeleton`
   - **Contents:** FastAPI lifespan & token auth, SQLite recent workspaces, path-safe File Explorer, `watchfiles` WebSocket events, Python Environment Detector, CodeMirror 6 multi-tab editor, and live Run / `pytest` console.

2. **Editor Productivity (Ruff Lint/Format, Project Search & Command Forge)**
   - **Branch:** `milestone_2_editor_productivity`
   - **Commits:**
     - `b584b63` — `feat: add Ruff lint/format, Project Search, and Command Forge`
     - `5c1cd74` — `feat: build PyForge v0.1 core workbench and Milestone 2 editor productivity`
   - **Contents:** `/api/ruff/check` & `/api/ruff/format`, inline wavy lint squiggles, Problems popover, Format-on-Save, `Ctrl+Shift+F` project-wide search (`ripgrep` + Python fallback), and `Ctrl+P` / `Ctrl+Shift+P` Command Forge palette.

3. **Python Intelligence (`basedpyright` LSP)**
   - **Branch:** `milestone_3_python_intelligence`
   - **Commits:**
     - `c884d68` — `feat: add basedpyright Python LSP intelligence (autocomplete, hover, go-to-definition)`
     - `511708f` — `feat: add basedpyright Python LSP intelligence (autocomplete, hover, go-to-definition)`
   - **Contents:** `LspManager` stdio/JSON-RPC bridge (`WS /ws/lsp/python`), `PythonLspClient` document sync, `.`-triggered type-aware autocomplete, Markdown hover cards, and `F12` / `Ctrl+Click` cross-file Go to Definition.

4. **Integrated PTY Terminal**
   - **Branch:** `milestone_4_integrated_pty_terminal`
   - **Commit:** `af69ea7` — `PyForge Progress Summary (v0.1 -> Milestone 4): ... Integrated PTY Terminal`
   - **Contents:** Linux `pty` + `SIGWINCH` session manager (`WS /ws/terminal/{term_id}`) with automatic `.venv` activation after `~/.bashrc`, streamed to `xterm.js` in the persistent Bottom Drawer (`` Ctrl+` ``).

5. **Visual Python Debugger (`debugpy` DAP)**
   - **Branch:** `milestone_5_visual_python_debugger`
   - **Commit:** `97fe031` — `feat: add visual Python debugger with debugpy (DAP), breakpoints, stepping, and variable inspector`
   - **Contents:** `DapManager` driving `debugpy.adapter`, clickable gutter breakpoints (`F9`), paused execution highlight (`▶`), stepping (`F5`/`F10`/`F11`/`Shift+F5`), Call Stack, Locals/Globals inspector, and Watch/Evaluate console.

6. **Git Workbench**
   - **Branch:** `milestone_6_git_workbench`
   - **Commit:** `a6c970a` — `feat: add Git Workbench (Source Control sidebar, Unified Diff Viewer, and Branch Switcher)`
   - **Contents:** Git service (`status`, `diff`, `add`/`reset`, `commit`, `log`, `checkout`), Source Control sidebar (`Ctrl+Shift+G`), Unified Diff Viewer, Recent Commits, and status-bar Branch Switcher.

7. **Python Plugin System & Live Scratchpad**
   - **Branch:** `milestone_7_python_plugin_system`
   - **Commit:** `1d202cf` — `feat: add Python Plugin System (SDK, host, 3 reference plugins) and Live Python Scratchpad`
   - **Contents:** Versioned `pyforge.plugin_sdk` (`v1.0`), `plugin.toml` manifest discovery (`plugins/` & `.pyforge/plugins/`), SQLite enable/disable lifecycle, 3 reference plugins (`todo-scanner`, `sqlite-inspector`, `python-metrics`), and Live Python Scratchpad (`Shift+Enter` `# %%` cell runner).

8. **CI, Settings, Session Restore, Bundle Splitting & Core Docs**
   - **Branch:** `main` — *Done directly on `main` to stabilize CI, production bundle splitting, and core documentation across the merged `v0.x` baseline before starting Phase 8.*
   - **Commit:** `246ade0` — `feat: add GitHub Actions CI, SQLite settings & session restore, Vite code-splitting, and docs`
   - **Contents:** GitHub Actions CI (`.github/workflows/ci.yml`), SQLite-backed `SettingsModal` (`Ctrl+,`), per-workspace session restore, Vite `manualChunks` splitting, `user-guide.md`, `plugin-development.md`, and `README.md`.

9. **Tauri v2 Native Desktop Shell**
   - **Branch:** `phase_8_tauri_v2_native_desktop_shell`
   - **Commits:**
     - `d0e22d6` — `feat: scaffold Tauri v2 native desktop shell with managed Python backend sidecar`
     - `2210c87` — `chore(tauri): lock Cargo dependencies and mark Tauri v2 shell verified in roadmap`
   - **Contents:** `src-tauri/` Rust shell, `SidecarManager` (dynamic port, 32-byte session token, `/api/health` polling, clean exit), native folder picker bridge (`tauriBridge.ts`), and `Cargo.lock`.

10. **Find All References & Rename Symbol**
    - **Branch:** `feat/lsp-references-rename`
    - **Commit:** `72a8ce9` — `feat(lsp): add Find All References (Shift+F12) and Rename Symbol (F2) UI`
    - **Contents:** LSP `references` (`Shift+F12` + Bottom Drawer References tab) and `prepareRename` / `rename` (`F2` + `RenameSymbolModal` applying multi-file `WorkspaceEdit`s).

11. **Project-Wide Search & Replace**
    - **Branch:** `feat/project-search-replace`
    - **Commit:** `8e7c100` — `feat(search): add project-wide Search & Replace and Building PyForge book`
    - **Contents:** `POST /api/search/replace` (`SearchService.replace_all()`) with literal/regex & path-scoping support, collapsible Replace UI in `SearchPanel.tsx`, and initial `docs/building-pyforge.md`.

12. **Split Editor Views**
    - **Branch:** `feat/split-editor-views`
    - **Commit:** `8b50dd0` — `feat(editor): add side-by-side and stacked split editor views`
    - **Contents:** Side-by-side (`horizontal`) and stacked (`vertical`) split panes in `App.tsx` sharing synchronized `tabs` buffer state, plus Command Forge split commands.

13. **Conditional Breakpoints, Logpoints & Debug Restart**
    - **Branch:** `feat/debug-conditions-restart`
    - **Commit:** `a428c50` — `feat(debug): add conditional breakpoints, logpoints, and Debug Restart (Ctrl+Shift+F5)`
    - **Contents:** `DebugBreakpointSpec` (`condition`, `log_message`) forwarded to `debugpy`, inline condition/logpoint editor in `DebugPanel.tsx`, and Debug Restart (`Ctrl+Shift+F5`).

14. **Multi-Language LSP Configuration UI**
    - **Branch:** `feat/multi-lang-lsp-config`
    - **Commit:** `53df4ea` — `feat(lsp): add multi-language LSP configuration UI and dynamic server management`
    - **Contents:** `lsp_servers` SQLite table with presets (`python`, `typescript`, `rust`, `go`, `cpp`), generalized `LspManager` & `PythonLspClient(language)`, and Language Servers management section in `SettingsModal.tsx`.

15. **Cross-Platform Sidecar Packaging**
    - **Branch:** `feat/sidecar-packaging`
    - **Commit:** `6c58434` — `feat(packaging): add standalone Python sidecar build and Tauri externalBin config`
    - **Contents:** `backend/pyforge_sidecar.py`, `scripts/build-sidecar.sh` (PyInstaller `--onefile`), `scripts/build-desktop.sh`, and `src-tauri/tauri.bundle.conf.json` (`externalBin`).

16. **Performance & Stability Audit**
    - **Branch:** `feat/perf-stability-audit`
    - **Commit:** `a53e184` — `perf(core): complete performance & stability audit across backend and frontend`
    - **Contents:** SQLite `WAL` mode, bounded histories & session pruning (`RunService`, `DapManager`, `PtyService`, `LspSession`), `MAX_RUN_CHUNKS = 2000` ring buffer & `CodeEditor` large-file optimization, `scripts/bench_perf.py`, and `backend/tests/test_perf_stability.py`.

17. **Commands Reference Guide (`docs/Command.md`)**
    - **Branch:** `main` — *Done directly on `main` as a standalone documentation-only commit with no code or runtime risk.*
    - **Commit:** `630e045` — `Create commands file to check how it working and testing.`
    - **Contents:** `docs/Command.md` documenting dev mode, Tauri desktop, packaging, and test/benchmark commands.

18. **Auto-Update & Opt-In Crash Reporting**
    - **Branch:** `main` — *Done directly on `main` as the final Phase 8 checklist item before tagging `v1.0.0`.*
    - **Commit:** `63dc17a` — `feat(diagnostics): add opt-in crash reporting and GitHub update checks`
    - **Contents:** Opt-in `crashes.jsonl` logging (`CrashLogService`), GitHub Releases `UpdateCheckService`, `/api/diagnostics/crashes` & `/api/updates/check`, React `ErrorBoundary`, status-bar update badge, and Settings UI controls.

19. **`v1.0.0` Desktop Release & Installer Build**
    - **Branch:** `main` (tag `v1.0.0`) — *Done directly on `main` as a release-preparation and version-bump commit to tag `v1.0.0`.*
    - **Commit:** `0ca0f07` — `chore(release): prepare PyForge v1.0.0 desktop installers`
    - **Contents:** Version bump to `1.0.0` across backend/frontend/Tauri, `build-desktop.sh` CWD fix, built & smoke-tested `PyForge_1.0.0_amd64.deb` (`33M`) and `PyForge_1.0.0_amd64.AppImage` (`110M`).

20. **Structured `pytest` Test Explorer (`v1.1`)**
    - **Branch:** `main` — *Done directly on `main` as a self-contained `v1.1` feature addition.*
    - **Commit:** `0244e96` — `feat(tests): add structured pytest Test Explorer with jump-to-traceback`
    - **Contents:** `TestExplorerService` (`pytest --collect-only -q` + `--junitxml`), `GET /api/tests/discover`, `POST /api/tests/run`, `TestExplorerPanel.tsx`, and Activity Rail **Tests** tab with jump-to-traceback.

21. **Saved Run Configurations & `.env` Loader (`v1.1`)**
    - **Branch:** `main` — *Done directly on `main` as a self-contained `v1.1` workflow upgrade.*
    - **Commit:** `e411789` — `feat(runner): add saved Run Configurations, .env loader, and build-log.md`
    - **Contents:** `env_loader.py` (`parse_dotenv` + `load_workspace_env`), `run_configs` SQLite table, `.env` injection in `RunService` & `DapManager`, `/api/run/configs` CRUD endpoints, `RunConfigModal.tsx`, and top-bar Run Configuration selector.

22. **Git Pull/Push & Hunk Staging (`v1.2`)**
    - **Branch:** `feat/git-pull-push-hunks`
    - **Commit:** `67137c0` — `feat(git): add Git Pull/Push, hunk staging, and harden TestExplorerService`
    - **Contents:** `POST /api/git/pull`, `POST /api/git/push`, `POST /api/git/stage-hunk` (`git apply --cached`), Pull/Push buttons with ahead/behind counts in `GitPanel.tsx`, per-hunk **Stage Hunk** / **Unstage Hunk** buttons in `DiffViewer.tsx`, and hardened `TestExplorerService`.

23. **TOML / YAML / JS / TS Syntax Highlighting (`v1.2`)**
    - **Branch:** `feat/editor-extra-langs`
    - **Commit:** `8d0f8ae` — `feat(editor): add TOML, YAML, JavaScript, and TypeScript syntax highlighting`
    - **Contents:** Installed `@codemirror/lang-javascript`, `@codemirror/lang-yaml`, and `@codemirror/legacy-modes` (`toml` via `StreamLanguage`), wired `.toml`, `.yaml`/`.yml`, `.js`/`.jsx`/`.mjs`/`.cjs`, and `.ts`/`.tsx`/`.mts`/`.cts` into `CodeEditor.tsx`, `languageLabel()` in `App.tsx`, and `vendor-codemirror-langs` in `vite.config.ts`.

24. **Inline Git Blame & Side-by-Side Diff (`v1.3`)**
    - **Branch:** `feat/git-blame-diff`
    - **Commit:** `03d77bf` — `feat(git): add inline Git Blame and Side-by-Side Diff Viewer`
    - **Contents:** `GET /api/git/blame` (`GitService.blame()` parsing `--line-porcelain`), `gitBlame.ts` CodeMirror 6 active-line inline blame widget, **Unified / Side-by-Side** toggle in `DiffViewer.tsx`, and `test_git_blame_returns_author_and_summary` in `test_git_sync_hunks.py`.

25. **Environment Package Viewer & Installer (`v1.3`)**
    - **Branch:** `feat/env-packages`
    - **Commit:** `68e7014` — `feat(envs): add active Python Environment Package Viewer and installer`
    - **Contents:** `EnvironmentService.list_packages()` (via `importlib.metadata`) & `install_package()` (`pip` with `uv pip` fallback & PEP 508 spec validation), `GET /api/envs/packages`, `POST /api/envs/install`, `test_env_packages.py`, and **Interpreters / Packages** tabs with filter & install input in `EnvRibbon.tsx`.

26. **Preset Keymaps (Default / VS Code / PyCharm / Vim) (`v1.3`)**
    - **Branch:** `feat/keymaps`
    - **Contents:** `keymap_preset` setting (`"default" | "vscode" | "pycharm" | "vim"`) in `UserSettings`, `@replit/codemirror-vim` (`^6.4.0`), `keymaps.ts` CodeMirror 6 `Compartment` bindings, and Keymap Preset selector in `SettingsModal.tsx`.
