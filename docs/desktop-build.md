# Building the PyForge Native Desktop App (Tauri v2)

PyForge's native desktop shell lives in `src-tauri/` and automatically spawns, authenticates (ephemeral localhost port + 32-byte random bearer token), and shuts down the Python FastAPI Core Engine alongside a native WebView window and OS folder picker.

---

## 1. Install Prerequisites (Linux Mint / Ubuntu / Debian)

### Step A — Install Linux System Libraries for Tauri v2
```bash
sudo apt update && sudo apt install -y \
  libwebkit2gtk-4.1-dev \
  libgtk-3-dev \
  build-essential \
  curl \
  wget \
  file \
  libxdo-dev \
  libssl-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  patchelf
```

### Step B — Install Rust (`rustup`)
```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustc --version && cargo --version
```

---

## 2. Run PyForge as a Native Desktop Window (Dev Mode)

Make sure backend dependencies are installed (`uv sync --directory backend`), then launch Tauri dev from the repository root:

```bash
pnpm --dir frontend tauri dev
```

What happens automatically:
1. Tauri compiles `src-tauri/` and starts Vite (`127.0.0.1:5173`).
2. `SidecarManager` allocates a free `127.0.0.1` port and cryptographic session token, launches `backend/.venv/bin/pyforge-backend`, and waits for `GET /api/health` to return `200 OK`.
3. The PyForge desktop window opens, fetches `{ http_base, ws_base, token }` via Tauri IPC (`get_backend_connection`), and enables the native OS **Browse** folder picker.
4. Closing the window cleanly terminates the Python backend process.

---

## 3. Build Installable Linux Packages (`.deb` & `.AppImage`)

```bash
pnpm --dir frontend tauri build
```

Generated installers appear under:
- `src-tauri/target/release/bundle/deb/PyForge_1.9.0_amd64.deb`
- `src-tauri/target/release/bundle/appimage/PyForge_1.9.0_amd64.AppImage`

### Bundling a Standalone Python Backend Sidecar
For distributing PyForge to machines without `uv` or a local Python environment, use the automated build scripts:

```bash
# Build only the standalone PyInstaller sidecar binary into src-tauri/binaries/
./scripts/build-sidecar.sh

# Build the standalone sidecar AND package .deb / .AppImage with externalBin enabled
# (automatically checks Linux deps via check-desktop-deps.sh and skips signing if TAURI_SIGNING_PRIVATE_KEY is unset)
./scripts/build-desktop.sh

# Fresh Linux desktop install: auto-generates local TAURI_SIGNING_PRIVATE_KEY in ~/.tauri/,
# builds the signed .deb package, and installs it via dpkg
./scripts/install-desktop.sh

# Clean reinstall: deletes old local TAURI_SIGNING_PRIVATE_KEY, removes installed py-forge,
# and re-runs ./scripts/install-desktop.sh with a fresh signing key
./scripts/reinstall-desktop.sh
```

`scripts/build-desktop.sh` uses `src-tauri/tauri.bundle.conf.json` (`bundle.externalBin`) so Tauri bundles the target-triple `pyforge-backend` executable right beside `pyforge-desktop`, where `src-tauri/src/sidecar.rs` automatically detects and launches it first.
