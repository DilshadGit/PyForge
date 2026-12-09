#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$HOME/.local/share/pnpm:$PATH"
cd "$ROOT_DIR"

KEY_DIR="${PYFORGE_TAURI_KEY_DIR:-$HOME/.tauri}"
KEY_FILE="$KEY_DIR/pyforge-local.key"
PUB_FILE="$KEY_DIR/pyforge-local.key.pub"

if [[ "${1:-}" != "--no-build" ]]; then
  echo "Removing old local TAURI_SIGNING_PRIVATE_KEY..."
  rm -f "$KEY_FILE" "$PUB_FILE"
  unset TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD TAURI_SIGNING_PUBLIC_KEY || true
fi

if dpkg -s py-forge >/dev/null 2>&1; then
  echo "Removing previously installed py-forge package..."
  sudo dpkg -r py-forge
fi

exec "$ROOT_DIR/scripts/install-desktop.sh" "$@"
