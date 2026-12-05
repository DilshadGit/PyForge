"""Python Plugin Host: manifest discovery, isolated loading, lifecycle & execution."""

from __future__ import annotations

import asyncio
import importlib.util
import io
import re
import shutil
import sys
import tomllib
import urllib.request
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from types import ModuleType
from typing import Any, Literal

from pyforge.db.store import StateStore
from pyforge.plugin_sdk import (
    PLUGIN_API_VERSION,
    PluginCommandResult,
    PluginContext,
    PluginItem,
    PluginStatusWidget,
    PluginTheme,
)
from pyforge.schemas import (
    PluginCommandInfo,
    PluginCommandResponse,
    PluginInfo,
    PluginLifecycleEventResponse,
    PluginResultItem,
    PluginStatusWidgetSchema,
    PluginThemeSchema,
)


@dataclass
class _LoadedCommand:
    id: str
    title: str
    handler_name: str
    description: str = ""


@dataclass
class _PluginRecord:
    id: str
    name: str
    version: str
    api_version: str
    description: str
    author: str
    source: Literal["builtin", "workspace"]
    plugin_dir: Path
    entry_file: Path
    enabled: bool = True
    loaded: bool = False
    error: str | None = None
    commands: list[_LoadedCommand] = field(default_factory=list)
    module: ModuleType | None = None

    def to_info(self) -> PluginInfo:
        return PluginInfo(
            id=self.id,
            name=self.name,
            version=self.version,
            api_version=self.api_version,
            description=self.description,
            author=self.author,
            source=self.source,
            enabled=self.enabled,
            loaded=self.loaded,
            error=self.error,
            commands=[
                PluginCommandInfo(id=c.id, title=c.title, description=c.description)
                for c in self.commands
            ],
        )


def _default_builtin_plugins_dir() -> Path:
    # backend/pyforge/services/plugin_service.py -> repo root / plugins
    return Path(__file__).resolve().parents[3] / "plugins"


class PluginService:
    """Discovers, isolates, enables/disables, and executes Python plugins."""

    def __init__(self, store: StateStore, builtin_dir: Path | None = None) -> None:
        self._store = store
        self._builtin_dir = builtin_dir or _default_builtin_plugins_dir()
        self._plugins: dict[str, _PluginRecord] = {}
        self._workspace_root: Path | None = None

    def reload(self, workspace_root: Path | None = None) -> list[PluginInfo]:
        if workspace_root is not None:
            self._workspace_root = workspace_root.resolve()

        saved_states = self._store.get_plugin_states()
        self._plugins.clear()

        roots: list[tuple[Path, Literal["builtin", "workspace"]]] = [
            (self._builtin_dir, "builtin"),
        ]
        if self._workspace_root is not None:
            roots.append((self._workspace_root / ".pyforge" / "plugins", "workspace"))

        for root_dir, source in roots:
            if not root_dir.exists() or not root_dir.is_dir():
                continue
            for manifest_path in sorted(root_dir.glob("*/plugin.toml")):
                record = self._parse_manifest(manifest_path, source, saved_states)
                if record is None:
                    continue
                if record.enabled and record.error is None:
                    self._load_module(record)
                self._plugins[record.id] = record

        return self.list_plugins()

    def _parse_manifest(
        self,
        manifest_path: Path,
        source: Literal["builtin", "workspace"],
        saved_states: dict[str, bool],
    ) -> _PluginRecord | None:
        plugin_dir = manifest_path.parent
        fallback_id = plugin_dir.name
        try:
            raw = tomllib.loads(manifest_path.read_text(encoding="utf-8"))
            meta = raw.get("plugin") or {}
            plugin_id = str(meta.get("id") or fallback_id).strip()
            name = str(meta.get("name") or plugin_id).strip()
            version = str(meta.get("version") or "0.1.0").strip()
            api_version = str(meta.get("api_version") or PLUGIN_API_VERSION).strip()
            description = str(meta.get("description") or "").strip()
            author = str(meta.get("author") or "").strip()
            entry = str(meta.get("entry") or "main.py").strip()

            commands: list[_LoadedCommand] = []
            for cmd in raw.get("commands") or []:
                if not isinstance(cmd, dict):
                    continue
                cid = str(cmd.get("id") or "").strip()
                title = str(cmd.get("title") or cid).strip()
                handler = str(cmd.get("handler") or cid).strip()
                if cid and handler:
                    commands.append(
                        _LoadedCommand(
                            id=cid,
                            title=title,
                            handler_name=handler,
                            description=str(cmd.get("description") or "").strip(),
                        )
                    )

            enabled = saved_states.get(plugin_id, True)
            return _PluginRecord(
                id=plugin_id,
                name=name,
                version=version,
                api_version=api_version,
                description=description,
                author=author,
                source=source,
                plugin_dir=plugin_dir,
                entry_file=(plugin_dir / entry).resolve(),
                enabled=enabled,
                commands=commands,
            )
        except Exception as exc:
            return _PluginRecord(
                id=fallback_id,
                name=fallback_id,
                version="0.0.0",
                api_version=PLUGIN_API_VERSION,
                description="",
                author="",
                source=source,
                plugin_dir=plugin_dir,
                entry_file=plugin_dir / "main.py",
                enabled=False,
                loaded=False,
                error=f"Invalid plugin.toml: {exc}",
            )

    def _load_module(self, record: _PluginRecord) -> None:
        if not record.entry_file.exists():
            record.error = f"Entry file not found: {record.entry_file.name}"
            record.loaded = False
            return

        safe_name = re.sub(r"[^a-zA-Z0-9_]", "_", record.id)
        mod_name = f"pyforge_plugin_{safe_name}"
        try:
            spec = importlib.util.spec_from_file_location(mod_name, record.entry_file)
            if spec is None or spec.loader is None:
                raise RuntimeError("Could not build module spec")
            module = importlib.util.module_from_spec(spec)
            sys.modules[mod_name] = module
            spec.loader.exec_module(module)
            record.module = module
            record.loaded = True
            record.error = None
        except Exception as exc:
            record.module = None
            record.loaded = False
            record.error = f"Failed to load plugin: {exc}"

    def list_plugins(self) -> list[PluginInfo]:
        return [
            self._plugins[key].to_info()
            for key in sorted(self._plugins.keys())
        ]

    def toggle_plugin(self, plugin_id: str, enabled: bool) -> PluginInfo:
        record = self._plugins.get(plugin_id)
        if record is None:
            raise KeyError(f"Plugin not found: {plugin_id}")
        self._store.set_plugin_enabled(plugin_id, enabled)
        record.enabled = enabled
        if enabled:
            self._load_module(record)
        else:
            record.module = None
            record.loaded = False
            record.error = None
        return record.to_info()

    async def run_command(
        self,
        plugin_id: str,
        command_id: str,
        workspace_root: Path,
        active_file: str | None = None,
        active_content: str | None = None,
        python_executable: str | None = None,
    ) -> PluginCommandResponse:
        record = self._plugins.get(plugin_id)
        if record is None:
            raise KeyError(f"Plugin not found: {plugin_id}")
        if not record.enabled:
            raise RuntimeError(f"Plugin '{record.name}' is disabled")
        if record.module is None:
            self._load_module(record)
        if record.module is None:
            raise RuntimeError(record.error or f"Plugin '{record.name}' failed to load")

        cmd = next((c for c in record.commands if c.id == command_id), None)
        if cmd is None:
            raise KeyError(f"Command '{command_id}' not found in plugin '{plugin_id}'")

        handler = getattr(record.module, cmd.handler_name, None)
        if not callable(handler):
            raise RuntimeError(
                f"Handler '{cmd.handler_name}' is missing or not callable in '{plugin_id}'"
            )

        ctx = PluginContext(
            workspace_root=workspace_root.resolve(),
            active_file=active_file,
            active_content=active_content,
            python_executable=python_executable,
        )

        raw_result: Any = await asyncio.wait_for(
            asyncio.to_thread(handler, ctx),
            timeout=15.0,
        )
        return self._normalize_result(plugin_id, command_id, raw_result)

    @staticmethod
    def _normalize_result(
        plugin_id: str,
        command_id: str,
        raw: Any,
    ) -> PluginCommandResponse:
        if isinstance(raw, PluginCommandResult):
            return PluginCommandResponse(
                plugin_id=plugin_id,
                command_id=command_id,
                summary=raw.summary,
                items=[
                    PluginResultItem(
                        title=item.title,
                        subtitle=item.subtitle,
                        path=item.path,
                        line=item.line,
                    )
                    for item in raw.items
                ],
                output=raw.output,
            )

        if isinstance(raw, dict):
            raw_items = raw.get("items") or []
            items: list[PluginResultItem] = []
            for item in raw_items:
                if isinstance(item, PluginItem):
                    items.append(
                        PluginResultItem(
                            title=item.title,
                            subtitle=item.subtitle,
                            path=item.path,
                            line=item.line,
                        )
                    )
                elif isinstance(item, dict):
                    items.append(
                        PluginResultItem(
                            title=str(item.get("title", "")),
                            subtitle=str(item.get("subtitle", "")),
                            path=item.get("path"),
                            line=item.get("line"),
                        )
                    )
            return PluginCommandResponse(
                plugin_id=plugin_id,
                command_id=command_id,
                summary=str(raw.get("summary") or "Completed"),
                items=items,
                output=str(raw.get("output") or ""),
            )

        return PluginCommandResponse(
            plugin_id=plugin_id,
            command_id=command_id,
            summary=str(raw),
            items=[],
            output="",
        )

    async def install_from_archive(self, workspace_root: Path, source: str) -> PluginInfo:
        cleaned = source.strip()
        if cleaned.startswith(("http://", "https://")):
            archive_bytes = await asyncio.to_thread(self._download_archive_sync, cleaned)
            fallback_name = Path(cleaned.split("?", 1)[0]).stem or "plugin"
        else:
            archive_path = Path(cleaned).expanduser().resolve()
            if not archive_path.is_file():
                raise FileNotFoundError(f"Plugin archive not found: {source}")
            archive_bytes = archive_path.read_bytes()
            fallback_name = archive_path.stem

        plugin_id = self._extract_plugin_zip(workspace_root.resolve(), archive_bytes, fallback_name)
        self.reload(workspace_root)
        installed = self._plugins.get(plugin_id)
        if installed is None:
            raise RuntimeError(f"Installed plugin '{plugin_id}' could not be loaded")
        return installed.to_info()

    @staticmethod
    def _download_archive_sync(url: str) -> bytes:
        req = urllib.request.Request(url, headers={"User-Agent": "PyForge-Plugin-Installer"})
        with urllib.request.urlopen(req, timeout=15.0) as resp:
            return resp.read(10 * 1024 * 1024)

    @staticmethod
    def _extract_plugin_zip(
        workspace_root: Path,
        archive_bytes: bytes,
        fallback_name: str,
    ) -> str:
        with zipfile.ZipFile(io.BytesIO(archive_bytes)) as zf:
            names = [n for n in zf.namelist() if n and not n.endswith("/")]
            manifest_candidates = [n for n in names if Path(n).name == "plugin.toml"]
            if not manifest_candidates:
                raise ValueError("Archive does not contain a plugin.toml manifest")

            # Pick shortest path (root plugin.toml or <top-dir>/plugin.toml)
            manifest_rel = min(manifest_candidates, key=len)
            prefix = ""
            if "/" in manifest_rel:
                prefix = manifest_rel.rsplit("/", 1)[0] + "/"

            raw_toml = tomllib.loads(zf.read(manifest_rel).decode("utf-8"))
            meta = raw_toml.get("plugin") or {}
            raw_id = str(meta.get("id") or fallback_name).strip()
            safe_id = re.sub(r"[^a-zA-Z0-9_-]", "-", raw_id).strip("-") or "custom-plugin"

            dest_dir = (workspace_root / ".pyforge" / "plugins" / safe_id).resolve()
            if dest_dir.exists():
                shutil.rmtree(dest_dir)
            dest_dir.mkdir(parents=True, exist_ok=True)

            for member in names:
                if prefix and not member.startswith(prefix):
                    continue
                rel_member = member[len(prefix) :] if prefix else member
                if not rel_member or rel_member.startswith("/") or ".." in Path(rel_member).parts:
                    raise ValueError(f"Unsafe path in plugin archive: {member}")
                target = (dest_dir / rel_member).resolve()
                if not target.is_relative_to(dest_dir):
                    raise ValueError(f"Path escapes plugin directory: {member}")
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(zf.read(member))

            return safe_id

    def uninstall_workspace_plugin(self, workspace_root: Path, plugin_id: str) -> bool:
        record = self._plugins.get(plugin_id)
        if record is None:
            raise KeyError(f"Plugin not found: {plugin_id}")
        if record.source != "workspace":
            raise ValueError("Cannot uninstall built-in plugins")
        if record.plugin_dir.exists():
            shutil.rmtree(record.plugin_dir)
        self.reload(workspace_root)
        return True

    async def collect_status_widgets(
        self,
        workspace_root: Path | None,
        active_file: str | None = None,
        python_executable: str | None = None,
    ) -> list[PluginStatusWidgetSchema]:
        if workspace_root is None:
            return []
        ctx = PluginContext(
            workspace_root=workspace_root.resolve(),
            active_file=active_file,
            python_executable=python_executable,
        )
        widgets: list[PluginStatusWidgetSchema] = []
        for record in list(self._plugins.values()):
            if not record.enabled or not record.loaded or record.module is None:
                continue
            hook = getattr(record.module, "get_status_widget", None)
            if not callable(hook):
                continue
            try:
                raw = await asyncio.wait_for(asyncio.to_thread(hook, ctx), timeout=2.0)
                if isinstance(raw, PluginStatusWidget) and raw.label.strip():
                    widgets.append(
                        PluginStatusWidgetSchema(
                            plugin_id=record.id,
                            label=raw.label.strip()[:60],
                            tooltip=raw.tooltip.strip()[:200],
                        )
                    )
                elif isinstance(raw, dict) and str(raw.get("label") or "").strip():
                    widgets.append(
                        PluginStatusWidgetSchema(
                            plugin_id=record.id,
                            label=str(raw["label"]).strip()[:60],
                            tooltip=str(raw.get("tooltip") or "").strip()[:200],
                        )
                    )
            except Exception:
                continue
        return widgets

    def list_themes(self) -> list[PluginThemeSchema]:
        themes: list[PluginThemeSchema] = []
        for record in list(self._plugins.values()):
            if not record.enabled or not record.loaded or record.module is None:
                continue
            hook = getattr(record.module, "get_themes", None)
            if not callable(hook):
                continue
            try:
                raw_list = hook()
                if not isinstance(raw_list, list):
                    continue
                for item in raw_list:
                    if isinstance(item, PluginTheme) and item.id.strip() and item.name.strip():
                        themes.append(
                            PluginThemeSchema(
                                plugin_id=record.id,
                                id=item.id.strip(),
                                name=item.name.strip(),
                                appearance=item.appearance,
                                background=item.background,
                                foreground=item.foreground,
                                accent=item.accent,
                            )
                        )
                    elif isinstance(item, dict) and item.get("id") and item.get("name"):
                        themes.append(
                            PluginThemeSchema(
                                plugin_id=record.id,
                                id=str(item["id"]).strip(),
                                name=str(item["name"]).strip(),
                                appearance="light"
                                if item.get("appearance") == "light"
                                else "dark",
                                background=str(item.get("background") or "#0F1115"),
                                foreground=str(item.get("foreground") or "#E6E9F0"),
                                accent=str(item.get("accent") or "#F59E0B"),
                            )
                        )
            except Exception:
                continue
        return themes

    async def dispatch_lifecycle_event(
        self,
        event: Literal["file_open", "file_save"],
        workspace_root: Path,
        path: str,
        content: str | None = None,
        python_executable: str | None = None,
    ) -> PluginLifecycleEventResponse:
        hook_name = "on_file_open" if event == "file_open" else "on_file_save"
        ctx = PluginContext(
            workspace_root=workspace_root.resolve(),
            active_file=path,
            active_content=content,
            python_executable=python_executable,
        )
        triggered = 0
        messages: list[str] = []
        for record in list(self._plugins.values()):
            if not record.enabled or not record.loaded or record.module is None:
                continue
            hook = getattr(record.module, hook_name, None)
            if not callable(hook):
                continue
            try:
                res = await asyncio.wait_for(asyncio.to_thread(hook, ctx), timeout=2.0)
                triggered += 1
                if isinstance(res, str) and res.strip():
                    messages.append(res.strip()[:200])
            except Exception:
                continue
        return PluginLifecycleEventResponse(triggered=triggered, messages=messages)
