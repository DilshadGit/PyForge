#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$HOME/.local/share/pnpm:$PATH"

missing=0

if ! command -v uv >/dev/null 2>&1; then
  echo "Error: 'uv' is not installed. Install it with:" >&2
  echo "  curl -LsSf https://astral.sh/uv/install.sh | sh" >&2
  missing=1
fi

if ! command -v cargo >/dev/null 2>&1 || ! command -v rustc >/dev/null 2>&1; then
  echo "Error: Rust ('cargo' / 'rustc') is not installed or not on PATH." >&2
  echo "Install it with:" >&2
  echo "  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh && source \"\$HOME/.cargo/env\"" >&2
  missing=1
fi

if [[ "$(uname -s)" == "Linux" ]]; then
  if ! command -v pkg-config >/dev/null 2>&1 || \
     ! pkg-config --exists glib-2.0 gobject-2.0 webkit2gtk-4.1 2>/dev/null || \
     ! command -v patchelf >/dev/null 2>&1; then
    echo "Error: Missing Linux C/GTK/WebKit build libraries (needed for glib-sys, webkit2gtk, and bundling)." >&2
    echo "Install them with:" >&2
    echo "  sudo apt update && sudo apt install -y build-essential pkg-config curl wget file patchelf libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev" >&2
    missing=1
  fi
fi

if [[ "$missing" -ne 0 ]]; then
  exit 1
fi

if [[ ! -d "$ROOT_DIR/backend/.venv" ]]; then
  echo "Syncing backend dependencies (backend/.venv missing)..."
  uv sync --directory "$ROOT_DIR/backend"
fi

if [[ ! -x "$ROOT_DIR/frontend/node_modules/.bin/tauri" ]]; then
  if command -v pnpm >/dev/null 2>&1; then
    echo "Installing frontend dependencies with pnpm..."
    pnpm install --dir "$ROOT_DIR/frontend"
  elif command -v npm >/dev/null 2>&1; then
    echo "Installing frontend dependencies with npm..."
    npm --prefix "$ROOT_DIR/frontend" install
  else
    echo "Error: Missing frontend dependencies and neither 'pnpm' nor 'npm' was found." >&2
    exit 1
  fi
fi
