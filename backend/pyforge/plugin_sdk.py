"""Versioned Python SDK for authoring PyForge plugins."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

PLUGIN_API_VERSION = "1.0"


@dataclass(frozen=True)
class PluginContext:
    """Context passed to every PyForge plugin command handler."""

    workspace_root: Path
    active_file: str | None = None
    active_content: str | None = None
    python_executable: str | None = None


@dataclass
class PluginItem:
    """A single structured result entry (optionally clickable to open path:line)."""

    title: str
    subtitle: str = ""
    path: str | None = None
    line: int | None = None


@dataclass
class PluginCommandResult:
    """Structured response returned by a plugin command handler."""

    summary: str
    items: list[PluginItem] = field(default_factory=list)
    output: str = ""


@dataclass
class PluginStatusWidget:
    """Optional status-bar badge returned by a plugin's get_status_widget(ctx) hook."""

    label: str
    tooltip: str = ""


@dataclass
class PluginTheme:
    """Custom workbench/editor theme returned by a plugin's get_themes() hook."""

    id: str
    name: str
    appearance: Literal["dark", "light"] = "dark"
    background: str = "#0F1115"
    foreground: str = "#E6E9F0"
    accent: str = "#F59E0B"
