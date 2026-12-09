#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$HOME/.local/share/pnpm:$PATH"

"$ROOT_DIR/scripts/check-desktop-deps.sh"
"$ROOT_DIR/scripts/build-sidecar.sh"

EXTRA_TAURI_ARGS=("$@")
if [[ -n "${TAURI_SIGNING_PUBLIC_KEY:-}" ]]; then
  PUBKEY_JSON="{\"plugins\":{\"updater\":{\"pubkey\":\"${TAURI_SIGNING_PUBLIC_KEY}\"}}}"
  EXTRA_TAURI_ARGS+=(-c "$PUBKEY_JSON")
fi

if [[ -z "${TAURI_SIGNING_PRIVATE_KEY:-}" ]]; then
  echo "TAURI_SIGNING_PRIVATE_KEY is not set; building local installers without updater signing."
  EXTRA_TAURI_ARGS+=(-c '{"bundle":{"createUpdaterArtifacts":false}}')
fi

echo "Building PyForge Tauri v2 desktop installers with bundled sidecar..."
cd "$ROOT_DIR"
"$ROOT_DIR/frontend/node_modules/.bin/tauri" build \
  --ignore-version-mismatches \
  --config "$ROOT_DIR/src-tauri/tauri.bundle.conf.json" \
  "${EXTRA_TAURI_ARGS[@]}"
