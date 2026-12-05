#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

"$ROOT_DIR/scripts/build-sidecar.sh"

echo "Building PyForge Tauri v2 desktop installers with bundled sidecar..."
cd "$ROOT_DIR"
"$ROOT_DIR/frontend/node_modules/.bin/tauri" build --ignore-version-mismatches --config "$ROOT_DIR/src-tauri/tauri.bundle.conf.json"
