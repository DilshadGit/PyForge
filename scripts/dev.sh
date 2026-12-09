#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

export PATH="$HOME/.local/bin:$HOME/.local/share/pnpm:$PATH"

if ! command -v uv >/dev/null 2>&1; then
  echo "Error: 'uv' is not installed. Install it with:" >&2
  echo "  curl -LsSf https://astral.sh/uv/install.sh | sh" >&2
  exit 1
fi

if [[ ! -d "$ROOT_DIR/backend/.venv" ]]; then
  echo "Syncing backend dependencies (backend/.venv missing)..."
  uv sync --directory "$ROOT_DIR/backend"
fi

if command -v pnpm >/dev/null 2>&1; then
  PKG_MGR="pnpm"
elif command -v npm >/dev/null 2>&1; then
  PKG_MGR="npm"
else
  echo "Error: Neither 'pnpm' nor 'npm' was found. Install Node.js + pnpm or npm first." >&2
  exit 1
fi

if [[ ! -d "$ROOT_DIR/frontend/node_modules" ]]; then
  echo "Installing frontend dependencies with $PKG_MGR..."
  if [[ "$PKG_MGR" == "pnpm" ]]; then
    pnpm install --dir "$ROOT_DIR/frontend"
  else
    npm --prefix "$ROOT_DIR/frontend" install
  fi
fi

echo "Starting PyForge backend (http://127.0.0.1:8765) and frontend (http://127.0.0.1:5173)..."

trap 'kill 0' INT TERM EXIT

uv run --directory "$ROOT_DIR/backend" pyforge-backend &
if [[ "$PKG_MGR" == "pnpm" ]]; then
  pnpm --dir "$ROOT_DIR/frontend" dev &
else
  npm --prefix "$ROOT_DIR/frontend" run dev &
fi

wait
