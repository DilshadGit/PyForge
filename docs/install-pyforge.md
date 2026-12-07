# Installing PyForge

This guide explains the best way to install and run **PyForge** on **Linux**, **Windows**, and **macOS** — whether you want a daily-driver desktop IDE or a live development setup.

---

## Which Option Should You Choose?

| Use Case | Recommended Method | Why |
| :--- | :--- | :--- |
| **Daily Python Coding (End Users)** | **Download & Install Desktop App** from GitHub Releases | Self-contained Tauri v2 app with the Python backend sidecar bundled inside — fast, offline-ready, no terminal setup required. |
| **Testing Your Own Local Build** | **Build & Install Locally** (`./scripts/build-desktop.sh`) | Packages your latest local changes into `.deb`, `.AppImage`, `.msi`, or `.dmg`. |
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

## 2. Build & Install Locally from Source

### Prerequisites
- **Python 3.12+** and **`uv`**
- **Node.js 22+** and **`pnpm`** (`corepack enable pnpm`)
- **Rust (`cargo` / `rustc`)**
- **Linux only:** `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`

### Build & Install on Linux (from the PyForge root directory)
```bash
# Sync backend & frontend dependencies
uv sync --directory backend
pnpm install --dir frontend

# 1. Build the standalone PyInstaller sidecar + Tauri v2 installers
./scripts/build-desktop.sh

# 2. Install the built .deb package (run from the PyForge root directory)
sudo dpkg -i ./src-tauri/target/release/bundle/deb/PyForge_1.9.0_amd64.deb

# 3. (Optional) Add a shortcut to your Desktop
cp /usr/share/applications/PyForge.desktop ~/Desktop/
chmod +x ~/Desktop/PyForge.desktop
```

Generated installers are placed in `src-tauri/target/release/bundle/`:
- **Linux:** `deb/PyForge_*_amd64.deb` and `appimage/PyForge_*_amd64.AppImage`
- **Windows:** `msi/PyForge_*.msi` and `nsis/PyForge_*-setup.exe`
- **macOS:** `dmg/PyForge_*.dmg` and `macos/PyForge.app`

### Updating Your Local Installed Build (After Branch Changes)
Whenever you add backend or frontend changes on a local branch, you can automatically remove any old installed `py-forge` package, rebuild, and install the latest version from `src-tauri/tauri.conf.json` in one command (no hardcoded version needed):

```bash
# Automatically build, remove old installed version, and install the latest .deb
./scripts/reinstall-desktop.sh

# Or if you already built the .deb and only want to replace the old installed version:
./scripts/reinstall-desktop.sh --no-build
```

*(When bumping to a new release version, run `./scripts/bump-version.sh <new-version>` — for example `./scripts/bump-version.sh 1.9.0` — to automatically update `backend/`, `frontend/`, `src-tauri/`, and `docs/install-pyforge.md` together.)*

If you prefer running the steps manually:

1. Close any running PyForge desktop window.
2. Rebuild the sidecar + `.deb` from the PyForge root directory:
   ```bash
   # Option A: Full build (.deb + .AppImage)
   ./scripts/build-desktop.sh

   # Option B: Faster .deb-only build (skips updater signing prompt locally)
   ./scripts/build-sidecar.sh
   ./frontend/node_modules/.bin/tauri build --bundles deb --config src-tauri/tauri.bundle.conf.json -c '{"bundle":{"createUpdaterArtifacts":false}}'
   ```
3. Upgrade the installed package in place (run from the `PyForge` root directory):
   ```bash
   sudo dpkg -i ./src-tauri/target/release/bundle/deb/PyForge_1.9.0_amd64.deb
   ```
   Or run the one-line rebuild & upgrade command (replace `1.9.0` with your current version in `src-tauri/tauri.conf.json`):
   ```bash
   ./scripts/build-sidecar.sh && ./frontend/node_modules/.bin/tauri build --bundles deb --config src-tauri/tauri.bundle.conf.json -c '{"bundle":{"createUpdaterArtifacts":false}}' && sudo dpkg -i src-tauri/target/release/bundle/deb/PyForge_1.9.0_amd64.deb
   ```

   Or using `apt` from the `PyForge` root directory:
   ```bash
   sudo apt install ./src-tauri/target/release/bundle/deb/PyForge_1.9.0_amd64.deb
   ```

   Make sure any running PyForge window/backend is closed before launching **PyForge** from **Menu → Programming → PyForge** so the new version loads cleanly.

### Reinstalling or Downgrading to an Older Version
If you need to roll back or reinstall an older version (for example `1.7.0` instead of `1.8.0`), close any running PyForge window first and run:

```bash
# Option A: Reinstall / downgrade from an older local or downloaded .deb file
sudo apt install --allow-downgrades ./src-tauri/target/release/bundle/deb/PyForge_1.7.0_amd64.deb

# (Or using dpkg directly:)
sudo dpkg -i --force-downgrade ./src-tauri/target/release/bundle/deb/PyForge_1.7.0_amd64.deb
```

If you no longer have the old `.deb` locally, either download it from [GitHub Releases](https://github.com/DilshadGit/PyForge/releases) or rebuild that tag from Git:

```bash
git checkout v1.7.0
./scripts/build-desktop.sh
sudo apt install --allow-downgrades ./src-tauri/target/release/bundle/deb/PyForge_1.7.0_amd64.deb
git checkout main
```

*(On **Windows**, **macOS**, or **Linux AppImage**, download the desired older release from `https://github.com/DilshadGit/PyForge/releases/tag/v1.7.0` and run/install it directly.)*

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

# Run one line directly
```bash
pnpm run dev

# or
./scripts/dev.sh
```