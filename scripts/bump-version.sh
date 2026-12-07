#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <new-version>   (example: $0 1.9.0)" >&2
  exit 1
fi

NEW_VERSION="${1#v}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

python3 - "$NEW_VERSION" <<'PY'
import json
import pathlib
import re
import sys

new_ver = sys.argv[1]
root = pathlib.Path(".")

# 1. Core package/manifest files
pyproject = root / "backend/pyproject.toml"
pyproject.write_text(
    re.sub(r'(?m)^version = "[^"]+"', f'version = "{new_ver}"', pyproject.read_text(), count=1)
)

init_py = root / "backend/pyforge/__init__.py"
init_py.write_text(
    re.sub(r'(?m)^__version__ = "[^"]+"', f'__version__ = "{new_ver}"', init_py.read_text(), count=1)
)

pkg_json = root / "frontend/package.json"
pkg_data = json.loads(pkg_json.read_text())
pkg_data["version"] = new_ver
pkg_json.write_text(json.dumps(pkg_data, indent=2) + "\n")

cargo_toml = root / "src-tauri/Cargo.toml"
cargo_toml.write_text(
    re.sub(r'(?m)^version = "[^"]+"', f'version = "{new_ver}"', cargo_toml.read_text(), count=1)
)

tauri_conf = root / "src-tauri/tauri.conf.json"
tauri_data = json.loads(tauri_conf.read_text())
old_ver = tauri_data["version"]
tauri_data["version"] = new_ver
tauri_conf.write_text(json.dumps(tauri_data, indent=2) + "\n")

# 2. Keep docs/install-pyforge.md and docs/desktop-build.md in sync automatically
install_doc = root / "docs/install-pyforge.md"
if install_doc.exists():
    text = install_doc.read_text()
    text = text.replace(f"PyForge_{old_ver}_amd64.deb", f"PyForge_{new_ver}_amd64.deb")
    text = text.replace(f"`{old_ver}` with your current version", f"`{new_ver}` with your current version")
    install_doc.write_text(text)

desktop_doc = root / "docs/desktop-build.md"
if desktop_doc.exists():
    text = desktop_doc.read_text()
    text = text.replace(f"PyForge_{old_ver}_amd64.deb", f"PyForge_{new_ver}_amd64.deb")
    text = text.replace(f"PyForge_{old_ver}_amd64.AppImage", f"PyForge_{new_ver}_amd64.AppImage")
    desktop_doc.write_text(text)

print(f"Updated PyForge version and docs/install-pyforge.md to {new_ver}")
PY
