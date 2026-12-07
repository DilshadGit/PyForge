"""Python environment discovery for uv, venv, poetry, conda, and system interpreters."""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
import shutil
import sys
from pathlib import Path
from typing import Literal

from pyforge.schemas import (
    CatalogPackageInfo,
    EnvPackageInfo,
    EnvPackageInstallResponse,
    EnvPackagesResponse,
    PythonEnvInfo,
    RequirementsExportResponse,
    StackPresetInfo,
)

_PKG_SPEC_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._\-\[\],=<>!~ ]*$")

_POPULAR_PACKAGES: list[tuple[str, str, str]] = [
    ("pip", "Core", "Python package installer (keep up to date)"),
    ("fastapi", "Web & API", "Modern high-performance async web API framework"),
    ("uvicorn", "Web & API", "Lightning-fast ASGI server for FastAPI"),
    ("flask", "Web & API", "Lightweight WSGI web application framework"),
    ("django", "Web & API", "Full-featured Python web framework"),
    ("httpx", "Web & API", "Next-generation async & sync HTTP client"),
    ("requests", "Web & API", "Simple HTTP library for Python"),
    ("pydantic", "Data & Validation", "Data validation using Python type hints"),
    ("sqlalchemy", "Database", "Python SQL toolkit and Object Relational Mapper"),
    ("numpy", "Data & AI", "Fundamental package for scientific computing"),
    ("pandas", "Data & AI", "Fast, flexible data analysis and manipulation"),
    ("matplotlib", "Data & AI", "Comprehensive library for static and interactive plots"),
    ("scikit-learn", "Data & AI", "Machine learning tools built on NumPy & SciPy"),
    ("typer", "CLI & Tools", "Build great CLIs easily with Python type hints"),
    ("rich", "CLI & Tools", "Rich text, tables, and progress bars in the terminal"),
    ("pytest", "Testing & Quality", "Feature-rich Python testing framework"),
    ("ruff", "Testing & Quality", "Extremely fast Python linter and code formatter"),
    ("python-dotenv", "Utilities", "Read key-value pairs from .env files"),
    ("psycopg[binary]", "Database", "Modern PostgreSQL adapter for Python"),
    ("alembic", "Database", "Lightweight database migration tool for SQLAlchemy"),
    ("polars", "Data & AI", "Blazingly fast DataFrame library"),
    ("ansible", "DevOps", "IT automation and configuration management"),
    ("boto3", "DevOps", "AWS SDK for Python"),
]

_STACK_PRESETS: list[StackPresetInfo] = [
    StackPresetInfo(
        id="ml",
        name="ML & Data Science",
        category="Data & AI",
        description="Core scientific computing, DataFrames, ML, and plotting.",
        packages=["numpy", "pandas", "scikit-learn", "matplotlib", "polars", "ipykernel"],
    ),
    StackPresetInfo(
        id="database",
        name="Database & PostgreSQL ORM",
        category="Database",
        description="SQLAlchemy ORM, Alembic migrations, PostgreSQL driver, and Redis.",
        packages=["sqlalchemy", "alembic", "psycopg[binary]", "sqlmodel", "redis"],
    ),
    StackPresetInfo(
        id="devops",
        name="DevOps & Cloud Automation",
        category="DevOps",
        description="Infrastructure automation, AWS SDK, SSH, config, and CLI tools.",
        packages=[
            "ansible",
            "boto3",
            "paramiko",
            "pydantic-settings",
            "python-dotenv",
            "rich",
            "httpx",
        ],
    ),
    StackPresetInfo(
        id="web",
        name="Web & Full-Stack API",
        category="Web & API",
        description="FastAPI, Uvicorn ASGI server, Jinja2 templates, and Playwright.",
        packages=["fastapi", "uvicorn[standard]", "jinja2", "httpx", "playwright"],
    ),
]

EnvKind = Literal["uv", "venv", "poetry", "conda", "system"]


class EnvironmentService:
    """Discovers usable Python interpreters for the active workspace."""

    async def discover(
        self,
        workspace_root: Path | None,
        active_executable: str | None = None,
    ) -> list[PythonEnvInfo]:
        candidates: list[tuple[Path, str, EnvKind]] = []
        seen: set[str] = set()

        def add_candidate(exe: Path, label: str, kind: EnvKind) -> None:
            if not exe.exists() or not os.access(exe, os.X_OK):
                return
            key = str(exe)
            if key in seen:
                return
            seen.add(key)
            candidates.append((exe, label, kind))

        if workspace_root is not None:
            root = workspace_root.resolve()
            has_uv_lock = (root / "uv.lock").exists()
            has_poetry_lock = (root / "poetry.lock").exists()
            for folder_name in (".venv", "venv", "env", "backend/.venv"):
                venv_dir = root / folder_name
                py_bin = self._python_binary_in_venv(venv_dir)
                if py_bin is not None:
                    kind: EnvKind = "venv"
                    if has_uv_lock or (venv_dir.parent / "uv.lock").exists():
                        kind = "uv"
                    elif has_poetry_lock or (venv_dir.parent / "poetry.lock").exists():
                        kind = "poetry"
                    add_candidate(py_bin, f"{folder_name} ({kind})", kind)

        conda_prefix = os.environ.get("CONDA_PREFIX")
        if conda_prefix:
            conda_bin = self._python_binary_in_venv(Path(conda_prefix))
            if conda_bin is not None:
                add_candidate(conda_bin, f"conda ({Path(conda_prefix).name})", "conda")

        current_py = Path(sys.executable)
        add_candidate(current_py, f"Runtime ({current_py.name})", "system")

        for name in ("python3", "python"):
            found = shutil.which(name)
            if found:
                add_candidate(Path(found), f"System ({name})", "system")

        versions = await asyncio.gather(
            *(self._probe_version(exe) for exe, _, _ in candidates),
            return_exceptions=False,
        )

        results: list[PythonEnvInfo] = []
        for (exe, label, kind), version in zip(candidates, versions, strict=True):
            if version is None:
                continue
            exe_str = str(exe)
            env_id = hashlib.sha1(exe_str.encode()).hexdigest()[:10]
            results.append(
                PythonEnvInfo(
                    id=env_id,
                    name=label,
                    executable=exe_str,
                    version=version,
                    kind=kind,
                    is_active=active_executable == exe_str,
                )
            )

        if results and not any(env.is_active for env in results):
            results[0].is_active = True

        return results

    @staticmethod
    def _python_binary_in_venv(venv_dir: Path) -> Path | None:
        for rel in (Path("bin/python"), Path("bin/python3"), Path("Scripts/python.exe")):
            candidate = venv_dir / rel
            if candidate.exists():
                return candidate
        return None

    @staticmethod
    async def _probe_version(executable: Path) -> str | None:
        try:
            proc = await asyncio.create_subprocess_exec(
                str(executable),
                "-c",
                "import sys; v = sys.version_info; print(f'{v.major}.{v.minor}.{v.micro}')",
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
            )
            stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=3.0)
            if proc.returncode == 0:
                return stdout.decode("utf-8", errors="replace").strip() or None
        except (OSError, TimeoutError):
            return None
        return None

    async def list_packages(self, executable: str) -> EnvPackagesResponse:
        exe = Path(executable)
        if not exe.exists():
            raise FileNotFoundError(f"Python interpreter not found: {executable}")

        script = (
            "import importlib.metadata, json; "
            "seen = {}; "
            "[seen.setdefault(d.metadata['Name'], d.version) "
            "for d in importlib.metadata.distributions() if d.metadata.get('Name')]; "
            "items = sorted(seen.items(), key=lambda x: x[0].lower()); "
            "print(json.dumps([{'name': n, 'version': v} for n, v in items]))"
        )
        proc = await asyncio.create_subprocess_exec(
            str(exe),
            "-c",
            script,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        try:
            stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=10.0)
        except TimeoutError:
            proc.kill()
            await proc.wait()
            return EnvPackagesResponse(executable=str(exe), packages=[])

        if proc.returncode != 0:
            return EnvPackagesResponse(executable=str(exe), packages=[])

        try:
            raw = json.loads(stdout.decode("utf-8", errors="replace"))
        except json.JSONDecodeError:
            raw = []
        packages = [
            EnvPackageInfo(name=str(item["name"]), version=str(item["version"]))
            for item in raw
            if isinstance(item, dict) and "name" in item and "version" in item
        ]
        return EnvPackagesResponse(executable=str(exe), packages=packages)

    async def list_catalog(self, executable: str) -> list[CatalogPackageInfo]:
        installed_res = await self.list_packages(executable)
        installed_map = {pkg.name.lower(): pkg.version for pkg in installed_res.packages}
        return [
            CatalogPackageInfo(
                name=name,
                category=category,
                description=description,
                installed=name.lower() in installed_map,
                installed_version=installed_map.get(name.lower()),
            )
            for name, category, description in _POPULAR_PACKAGES
        ]

    @staticmethod
    def _validate_pkg_spec(package: str) -> str:
        spec = package.strip()
        if not spec or spec.startswith("-") or not _PKG_SPEC_RE.match(spec):
            raise ValueError(f"Invalid package specifier: {package}")
        return spec

    async def _run_pip_action(
        self,
        executable: str,
        spec: str,
        pip_args: list[str],
        uv_args: list[str],
    ) -> EnvPackageInstallResponse:
        exe = Path(executable)
        if not exe.exists():
            raise FileNotFoundError(f"Python interpreter not found: {executable}")

        cmd = [str(exe), "-m", "pip", *pip_args]
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        try:
            stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=120.0)
        except TimeoutError:
            proc.kill()
            await proc.wait()
            return EnvPackageInstallResponse(
                ok=False,
                package=spec,
                output="Package operation timed out after 120s",
            )

        out_text = stdout.decode("utf-8", errors="replace").strip()
        if proc.returncode != 0 and "No module named pip" in out_text:
            uv_bin = shutil.which("uv")
            if uv_bin:
                uv_proc = await asyncio.create_subprocess_exec(
                    uv_bin,
                    "pip",
                    *uv_args,
                    "--python",
                    str(exe),
                    spec,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                )
                try:
                    uv_out, _ = await asyncio.wait_for(uv_proc.communicate(), timeout=120.0)
                    return EnvPackageInstallResponse(
                        ok=uv_proc.returncode == 0,
                        package=spec,
                        output=uv_out.decode("utf-8", errors="replace").strip(),
                    )
                except TimeoutError:
                    uv_proc.kill()
                    await uv_proc.wait()
                    return EnvPackageInstallResponse(
                        ok=False,
                        package=spec,
                        output="uv pip operation timed out after 120s",
                    )

        return EnvPackageInstallResponse(
            ok=proc.returncode == 0,
            package=spec,
            output=out_text,
        )

    async def install_package(self, executable: str, package: str) -> EnvPackageInstallResponse:
        spec = self._validate_pkg_spec(package)
        return await self._run_pip_action(executable, spec, ["install", spec], ["install"])

    def list_stack_presets(self) -> list[StackPresetInfo]:
        return list(_STACK_PRESETS)

    async def install_stack_preset(
        self, executable: str, preset_id: str
    ) -> EnvPackageInstallResponse:
        preset = next((p for p in _STACK_PRESETS if p.id == preset_id), None)
        if preset is None:
            raise ValueError(f"Unknown stack preset: {preset_id}")
        specs = [self._validate_pkg_spec(pkg) for pkg in preset.packages]
        return await self._run_pip_action(executable, preset.name, ["install", *specs], ["install"])

    async def upgrade_package(self, executable: str, package: str) -> EnvPackageInstallResponse:
        spec = self._validate_pkg_spec(package)
        return await self._run_pip_action(
            executable, spec, ["install", "--upgrade", spec], ["install", "--upgrade"]
        )

    async def uninstall_package(self, executable: str, package: str) -> EnvPackageInstallResponse:
        spec = self._validate_pkg_spec(package)
        return await self._run_pip_action(
            executable, spec, ["uninstall", "-y", spec], ["uninstall"]
        )

    async def export_requirements(
        self, executable: str, workspace_root: Path
    ) -> RequirementsExportResponse:
        pkgs_res = await self.list_packages(executable)
        lines = [f"{pkg.name}=={pkg.version}" for pkg in pkgs_res.packages]
        out_path = workspace_root / "requirements.txt"
        out_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
        return RequirementsExportResponse(ok=True, path="requirements.txt", count=len(lines))
