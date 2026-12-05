#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
OUT_DIR="$ROOT_DIR/src-tauri/binaries"

HOST_TRIPLE="$(rustc -vV | awk '/^host: / { print $2 }')"
if [[ -z "$HOST_TRIPLE" ]]; then
  echo "Error: Could not determine Rust host target triple via rustc -vV" >&2
  exit 1
fi

EXT=""
if [[ "$HOST_TRIPLE" == *"windows"* ]]; then
  EXT=".exe"
fi

echo "Building standalone pyforge-backend sidecar for $HOST_TRIPLE..."

uv run --directory "$BACKEND_DIR" --with pyinstaller pyinstaller \
  --noconfirm \
  --clean \
  --onefile \
  --name pyforge-backend \
  --collect-all pyforge \
  --collect-all uvicorn \
  --collect-all fastapi \
  --collect-all pydantic \
  --collect-all watchfiles \
  pyforge_sidecar.py

mkdir -p "$OUT_DIR"
TARGET_BIN="$OUT_DIR/pyforge-backend-${HOST_TRIPLE}${EXT}"
cp "$BACKEND_DIR/dist/pyforge-backend${EXT}" "$TARGET_BIN"
chmod +x "$TARGET_BIN" 2>/dev/null || true

echo "Sidecar binary ready: $TARGET_BIN"
