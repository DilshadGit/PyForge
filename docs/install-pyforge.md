# Installing PyForge

This guide explains the best way to install and run **PyForge** on **Linux**, **Windows**, and **macOS** — whether you want a daily-driver desktop IDE or a live development setup.

---

## Which Option Should You Choose?

| Use Case | Recommended Method | Why |
| :--- | :--- | :--- |
| **Daily Python Coding (End Users)** | **Download & Install Desktop App** from GitHub Releases | Self-contained Tauri v2 app with the Python backend sidecar bundled inside — fast, offline-ready, no terminal setup required. |
| **Testing Your Own Local Build** | **Build & Install Locally** (`./scripts/install-desktop.sh`) | Packages your latest local changes into `.deb`, `.AppImage`, `.msi`, or `.dmg`. |
| **Developing PyForge Itself** | **Live Dev Server** (`pyforge-backend` + `pnpm dev`) | Gives Vite hot-reload and FastAPI auto-reload while editing PyForge's own code. |

> **Recommendation:** For normal daily work on any PC, **download and install the desktop app locally** rather than running from a live dev server. PyForge needs direct access to your local filesystem, Python virtualenvs (`.venv`, `uv`, `conda`), `basedpyright`, `ruff`, `debugpy`, and OS shell/PTY.

> **In-App Upgrades:** When a new signed GitHub Release is available, open **Settings (`Ctrl+,`) → Updates → Upgrade & Restart** to download and relaunch automatically (supported natively on Linux `.AppImage`, Windows `.msi`/`.exe`, and macOS `.app`/`.dmg`; Linux `.deb` installs upgrade via `sudo dpkg -i`).

---

## 1. Install the Desktop App (All Operating Systems)

Download the latest release installer for your OS from **[teachcloud.dev/pyforge](https://teachcloud.dev/pyforge)** (or the **GitHub Releases** page at `DilshadGit/PyForge/releases`).

### Linux (Ubuntu / Debian / Linux Mint / Pop!_OS)
**Option A — System Package (`.deb`, Recommended):**
```bash
sudo dpkg -i PyForge_*_amd64.deb
sudo apt-get install -f   # only if any runtime dependency (e.g. libwebkit2gtk-4.1-0) is missing
```
Launch **PyForge** from **Menu → Programming → PyForge** (or run `pyforge-desktop` in your terminal).

To also add a **PyForge** shortcut on your **Desktop** (Linux Mint / Ubuntu):
```bash
cp /usr/share/applications/PyForge.desktop ~/Desktop/
chmod +x ~/Desktop/PyForge.desktop
```
*(To uninstall later: `sudo apt remove py-forge`.)*

**Option B — Portable AppImage (Ubuntu, Fedora, Arch, openSUSE, and other distros):**
```bash
chmod +x PyForge_*_amd64.AppImage
./PyForge_*_amd64.AppImage
```
*(If your distro lacks `libfuse2`, run `./PyForge_*_amd64.AppImage --appimage-extract-and-run`.)*

### Windows (Windows 10 / Windows 11 — x64)
1. Download `PyForge_*_x64_en-US.msi` (or `PyForge_*_x64-setup.exe`) from GitHub Releases.
2. Double-click the installer and follow the setup wizard (WebView2 is included on Windows 11 and installed automatically if needed on Windows 10).
3. Launch **PyForge** from the Start Menu. The integrated terminal uses **`pywinpty`** (PowerShell / `cmd.exe`).

### macOS (Apple Silicon `aarch64` & Intel `x64`)
1. Download `PyForge_*_aarch64.dmg` (Apple Silicon M1/M2/M3/M4) or `PyForge_*_x64.dmg` (Intel) from GitHub Releases.
2. Open the `.dmg` and drag **PyForge.app** into **Applications**.
3. *First launch (if unsigned):* Right-click **PyForge.app** → **Open** (or go to **System Settings → Privacy & Security → Open Anyway**).

---

## 2. Build & Install Locally from Source (Fresh Machine)

Follow these steps in order when cloning PyForge onto a new machine (also summarized in [requirements.txt](../requirements.txt)).

### Step 1 — Install Prerequisites
- **Linux (Ubuntu / Debian / Linux Mint) system libraries for Tauri v2:**
  ```bash
  sudo apt update && sudo apt install -y \
    build-essential pkg-config curl wget file patchelf \
    libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
    librsvg2-dev libxdo-dev libssl-dev
  ```
- **Python 3.12+ & `uv`:** [Install `uv`](https://docs.astral.sh/uv/getting-started/installation/)
- **Node.js 22+ & `pnpm`:** e.g. via `nvm install 22` and `sudo npm install -g pnpm` (or `corepack enable pnpm`; `./scripts/dev.sh` also works with `npm` if `pnpm` is not installed)
- **Rust (`cargo` / `rustc`):**
  ```bash
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  source "$HOME/.cargo/env"
  ```

### Step 2 — Sync Backend & Frontend Dependencies
Run from the `PyForge` repository root:
```bash
uv sync --directory backend
pnpm install --dir frontend
```

### Step 3 — Build & Install the `.deb` Package (Linux)
> **Note:** The `src-tauri/target/release/bundle/deb/` folder does not exist until the Tauri build completes without errors.

**Fresh install (automatically generates a local `TAURI_SIGNING_PRIVATE_KEY` in `~/.tauri/`, builds sidecar + `.deb`, and installs it):**
```bash
./scripts/install-desktop.sh
```

**Reinstall / clean upgrade (deletes the old local `TAURI_SIGNING_PRIVATE_KEY`, removes any old `py-forge` package, and re-runs `./scripts/install-desktop.sh` to generate a brand-new key, rebuild, and install):**
```bash
./scripts/reinstall-desktop.sh
```

**Or run build and install manually:**
```bash
# 1. Build the standalone PyInstaller sidecar + Tauri v2 installers (.deb & .AppImage)
./scripts/build-desktop.sh

# 2. Install the generated .deb package
sudo apt install ./src-tauri/target/release/bundle/deb/PyForge_1.9.0_amd64.deb
```

Optional — add a **PyForge** shortcut on your **Desktop**:
```bash
cp /usr/share/applications/PyForge.desktop ~/Desktop/
chmod +x ~/Desktop/PyForge.desktop
```

Generated installers are placed in `src-tauri/target/release/bundle/`:
- **Linux:** `deb/PyForge_*_amd64.deb` and `appimage/PyForge_*_amd64.AppImage`
- **Windows:** `msi/PyForge_*.msi` and `nsis/PyForge_*-setup.exe`
- **macOS:** `dmg/PyForge_*.dmg` and `macos/PyForge.app`

### Upgrading to the Latest Version (e.g. `1.4.0` → `1.9.0`)
Close any running PyForge window, pull the latest code, and upgrade **directly to the latest version in one step** — you do **not** need to install intermediate versions, and old `py-forge` versions are removed/replaced rather than kept alongside the latest:

```bash
git pull
uv sync --directory backend
pnpm install --dir frontend
./scripts/reinstall-desktop.sh
```

*(If you already built the `.deb` with `./scripts/build-desktop.sh`, you can pass `./scripts/reinstall-desktop.sh --no-build` or run `sudo apt install ./src-tauri/target/release/bundle/deb/PyForge_1.9.0_amd64.deb` to replace the old package in place.)*

*(For maintainers bumping a release version, run `./scripts/bump-version.sh <new-version>` — for example `./scripts/bump-version.sh 1.9.0` — to update `backend/`, `frontend/`, `src-tauri/`, and the docs together.)*

### Rolling Back to an Older Version (Optional)
If you ever need to downgrade to a specific older release tag (replace `<version>` with the target version, e.g. from [GitHub Releases](https://github.com/DilshadGit/PyForge/releases)):
```bash
git checkout v<version>
./scripts/build-desktop.sh
sudo apt install --allow-downgrades ./src-tauri/target/release/bundle/deb/PyForge_<version>_amd64.deb
git checkout main
```

---

## 3. Live Dev Server Mode (For PyForge Contributors)

Use this mode only when actively developing PyForge itself:

```bash
# Terminal 1: Python FastAPI Core Engine (http://127.0.0.1:8765)
uv run --directory backend pyforge-backend

# Terminal 2: Vite React + CodeMirror 6 UI (http://127.0.0.1:5173)
pnpm --dir frontend dev
```

Or launch the Tauri desktop window in dev mode:
```bash
pnpm --dir frontend tauri dev
```

### One-Command Dev Mode
`./scripts/dev.sh` automatically syncs `backend/.venv` and `frontend/node_modules` if missing, falls back to `npm` if `pnpm` is not installed, and starts both servers (`http://127.0.0.1:8765` and `http://127.0.0.1:5173`):
```bash
./scripts/dev.sh
# or, if pnpm is installed:
pnpm run dev
```