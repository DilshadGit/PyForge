#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$HOME/.local/share/pnpm:$PATH"
cd "$ROOT_DIR"

VERSION="$(python3 -c 'import json; print(json.load(open("src-tauri/tauri.conf.json"))["version"])')"
DEB_PATH="$ROOT_DIR/src-tauri/target/release/bundle/deb/PyForge_${VERSION}_amd64.deb"

KEY_DIR="${PYFORGE_TAURI_KEY_DIR:-$HOME/.tauri}"
KEY_FILE="$KEY_DIR/pyforge-local.key"
PUB_FILE="$KEY_DIR/pyforge-local.key.pub"

ensure_signing_key() {
  if [[ -n "${TAURI_SIGNING_PRIVATE_KEY:-}" ]]; then
    if [[ "${TAURI_SIGNING_PRIVATE_KEY}" != /* ]] || [[ -f "${TAURI_SIGNING_PRIVATE_KEY}" ]]; then
      return 0
    fi
  fi

  if [[ ! -f "$KEY_FILE" || ! -f "$PUB_FILE" ]]; then
    mkdir -p "$KEY_DIR"
    echo "Generating local Tauri signing keypair in $KEY_DIR..."
    "$ROOT_DIR/frontend/node_modules/.bin/tauri" signer generate --ci --force -w "$KEY_FILE"
  fi

  export TAURI_SIGNING_PRIVATE_KEY="$KEY_FILE"
  export TAURI_SIGNING_PRIVATE_KEY_PASSWORD=""
  export TAURI_SIGNING_PUBLIC_KEY="$(tr -d '\r\n' < "$PUB_FILE")"
}

if [[ "${1:-}" != "--no-build" ]]; then
  "$ROOT_DIR/scripts/check-desktop-deps.sh"
  ensure_signing_key
  if [[ "$(uname -s)" == "Linux" ]]; then
    "$ROOT_DIR/scripts/build-desktop.sh" --bundles deb
  else
    "$ROOT_DIR/scripts/build-desktop.sh"
  fi
fi

if [[ ! -f "$DEB_PATH" ]]; then
  echo "Error: Expected .deb not found at $DEB_PATH" >&2
  exit 1
fi

echo "Installing PyForge v${VERSION} from $DEB_PATH..."
sudo dpkg -i "$DEB_PATH"
echo "PyForge v${VERSION} is installed."
