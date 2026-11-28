"""Python environment discovery for uv, venv, poetry, conda, and system interpreters."""

from __future__ import annotations

import asyncio
import hashlib
import os
import shutil
import sys
from pathlib import Path
from typing import Literal

from pyforge.schemas import PythonEnvInfo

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
