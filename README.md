# PyForge
# Name: Dilshad Abdulla

An original, Python-first Code Editor & IDE built with a decoupled **Python (FastAPI)** core engine, a **React + TypeScript + CodeMirror 6** frontend, and a lightweight **Tauri v2** desktop shell.

## Documentation

- [Roadmap & Vision](docs/roadmap.md) — Product concept, starting strategy, and Phase 0–8 roadmap
- [Technology Stack & Rationale](docs/tech-stack.md) — Languages, frameworks, and protocol choices
- [Architecture Blueprint (ADR)](docs/architecture.md) — Finalized architecture, monorepo layout, API contract, and Minimal Forge UX spec

## Architecture at a Glance

- **Backend (`backend/`):** Python 3.12+, FastAPI, Uvicorn, Pydantic v2, SQLite (managed with `uv`)
- **Frontend (`frontend/`):** React, TypeScript, Vite, Tailwind CSS, CodeMirror 6 (managed with `pnpm`)
- **Desktop Shell (`src-tauri/`):** Tauri v2 (planned once Rust & WebKitGTK prerequisites are installed)
- **Code Intelligence:** `basedpyright` (LSP) + `ruff` (linting & formatting)

## Quick Start (Dev Mode)

Run the Python Core Engine in one terminal:

```bash
uv run --directory backend pyforge-backend
```

Run the Minimal Forge UI in a second terminal:

```bash
pnpm --dir frontend dev
```

Then open `http://127.0.0.1:5173` in your browser and click **Open Folder** to load any local Python project.

### Running Tests

```bash
# Backend lint & tests
uv run --directory backend ruff check pyforge tests
uv run --directory backend pytest -v

# Frontend typecheck, tests & production build
pnpm --dir frontend typecheck
pnpm --dir frontend test
pnpm --dir frontend build
```

## License

MIT — see [LICENSE](LICENSE).
