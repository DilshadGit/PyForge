"""PyInstaller entrypoint for the standalone PyForge desktop sidecar binary."""

from pyforge.main import run_cli

if __name__ == "__main__":
    run_cli()
