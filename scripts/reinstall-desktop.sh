#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(python3 -c 'import json; print(json.load(open("src-tauri/tauri.conf.json"))["version"])')"
DEB_PATH="$ROOT_DIR/src-tauri/target/release/bundle/deb/PyForge_${VERSION}_amd64.deb"

if [[ "${1:-}" != "--no-build" ]]; then
  echo "Building PyForge v${VERSION} sidecar and .deb package..."
  "$ROOT_DIR/scripts/build-sidecar.sh"
  "$ROOT_DIR/frontend/node_modules/.bin/tauri" build \
    --ignore-version-mismatches \
    --bundles deb \
    --config "$ROOT_DIR/src-tauri/tauri.bundle.conf.json" \
    -c '{"bundle":{"createUpdaterArtifacts":false}}'
fi

if [[ ! -f "$DEB_PATH" ]]; then
  echo "Error: Expected .deb not found at $DEB_PATH" >&2
  exit 1
fi

if dpkg -s py-forge >/dev/null 2>&1; then
  echo "Removing previously installed py-forge package..."
  sudo dpkg -r py-forge
fi

echo "Installing PyForge v${VERSION} from $DEB_PATH..."
sudo dpkg -i "$DEB_PATH"
echo "PyForge v${VERSION} is installed."
