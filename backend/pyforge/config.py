"""Runtime configuration for the PyForge backend."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-driven settings for the local PyForge backend."""

    model_config = SettingsConfigDict(env_prefix="PYFORGE_", extra="ignore")

    host: str = "127.0.0.1"
    port: int = 8765
    token: str = ""
    dev_mode: bool = True
    data_dir: Path = Path.home() / ".local" / "share" / "pyforge"
    allowed_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:1420",
        "http://127.0.0.1:1420",
        "tauri://localhost",
        "http://tauri.localhost",
    ]
