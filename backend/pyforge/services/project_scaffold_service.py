"""New Python project scaffolding service (.venv, frameworks, git, GitHub)."""

from __future__ import annotations

import asyncio
import os
import re
import shutil
import sys
from dataclasses import dataclass
from pathlib import Path

from pyforge.schemas import ProjectFrameworkId, ProjectTemplateInfo, WorkspaceCreateRequest

_PYTHON_GITIGNORE = """# Python
__pycache__/
*.py[cod]
*$py.class
*.so
.Python
build/
dist/
*.egg-info/
.venv/
venv/
ENV/
.pytest_cache/
.ruff_cache/
.mypy_cache/
.coverage
htmlcov/
.env
.DS_Store
"""


@dataclass(frozen=True)
class _TemplateSpec:
    info: ProjectTemplateInfo
    files: dict[str, str]


def _slug_package(name: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_]+", "_", name.strip()).strip("_").lower()
    if not slug or slug[0].isdigit():
        slug = f"app_{slug}" if slug else "app"
    return slug


def _build_templates(project_name: str) -> dict[ProjectFrameworkId, _TemplateSpec]:
    pkg = _slug_package(project_name)
    return {
        "python": _TemplateSpec(
            info=ProjectTemplateInfo(
                id="python",
                name="Plain Python",
                description="Clean Python starter with pytest ready to run.",
                packages=["pytest"],
                entry_file="main.py",
            ),
            files={
                "main.py": (
                    "def greet(name: str) -> str:\n"
                    '    return f"Hello from {name}!"\n\n\n'
                    'if __name__ == "__main__":\n'
                    f'    print(greet("{project_name}"))\n'
                ),
                "tests/test_main.py": (
                    "from main import greet\n\n\n"
                    "def test_greet() -> None:\n"
                    '    assert "PyForge" in greet("PyForge")\n'
                ),
            },
        ),
        "fastapi": _TemplateSpec(
            info=ProjectTemplateInfo(
                id="fastapi",
                name="FastAPI",
                description="Modern async REST API with Uvicorn and TestClient tests.",
                packages=["fastapi", "uvicorn", "httpx", "pytest"],
                entry_file="main.py",
            ),
            files={
                "main.py": (
                    "from fastapi import FastAPI\n\n"
                    f'app = FastAPI(title="{project_name}")\n\n\n'
                    '@app.get("/")\n'
                    "def read_root() -> dict[str, str]:\n"
                    f'    return {{"app": "{project_name}", "status": "running"}}\n\n\n'
                    '@app.get("/health")\n'
                    "def health() -> dict[str, str]:\n"
                    '    return {"status": "ok"}\n'
                ),
                "tests/test_main.py": (
                    "from fastapi.testclient import TestClient\n"
                    "from main import app\n\n"
                    "client = TestClient(app)\n\n\n"
                    "def test_health() -> None:\n"
                    '    res = client.get("/health")\n'
                    "    assert res.status_code == 200\n"
                    '    assert res.json() == {"status": "ok"}\n'
                ),
            },
        ),
        "flask": _TemplateSpec(
            info=ProjectTemplateInfo(
                id="flask",
                name="Flask",
                description="Lightweight Flask web app with starter route and pytest.",
                packages=["flask", "pytest"],
                entry_file="app.py",
            ),
            files={
                "app.py": (
                    "from flask import Flask, jsonify\n\n"
                    "app = Flask(__name__)\n\n\n"
                    '@app.get("/")\n'
                    "def index():\n"
                    f'    return jsonify({{"app": "{project_name}", "status": "ok"}})\n\n\n'
                    'if __name__ == "__main__":\n'
                    "    app.run(debug=True)\n"
                ),
                "tests/test_app.py": (
                    "from app import app\n\n\n"
                    "def test_index() -> None:\n"
                    "    client = app.test_client()\n"
                    '    res = client.get("/")\n'
                    "    assert res.status_code == 200\n"
                ),
            },
        ),
        "django": _TemplateSpec(
            info=ProjectTemplateInfo(
                id="django",
                name="Django",
                description="Django web project skeleton with manage.py and settings.",
                packages=["django", "pytest"],
                entry_file="manage.py",
            ),
            files={
                "manage.py": (
                    "#!/usr/bin/env python\n"
                    "import os\n"
                    "import sys\n\n\n"
                    "def main() -> None:\n"
                    f'    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "{pkg}.settings")\n'
                    "    from django.core.management import execute_from_command_line\n"
                    "    execute_from_command_line(sys.argv)\n\n\n"
                    'if __name__ == "__main__":\n'
                    "    main()\n"
                ),
                f"{pkg}/__init__.py": "",
                f"{pkg}/settings.py": (
                    "from pathlib import Path\n\n"
                    "BASE_DIR = Path(__file__).resolve().parent.parent\n"
                    'SECRET_KEY = "dev-only-change-me"\n'
                    "DEBUG = True\n"
                    "ALLOWED_HOSTS = []\n"
                    "INSTALLED_APPS = [\n"
                    '    "django.contrib.contenttypes",\n'
                    '    "django.contrib.staticfiles",\n'
                    "]\n"
                    f'ROOT_URLCONF = "{pkg}.urls"\n'
                    'STATIC_URL = "static/"\n'
                ),
                f"{pkg}/urls.py": (
                    "from django.http import JsonResponse\n"
                    "from django.urls import path\n\n\n"
                    "def health(_request):\n"
                    '    return JsonResponse({"status": "ok"})\n\n\n'
                    "urlpatterns = [\n"
                    '    path("health/", health),\n'
                    "]\n"
                ),
            },
        ),
        "typer": _TemplateSpec(
            info=ProjectTemplateInfo(
                id="typer",
                name="CLI (Typer)",
                description="Typed command-line application built with Typer.",
                packages=["typer", "pytest"],
                entry_file="cli.py",
            ),
            files={
                "cli.py": (
                    "import typer\n\n"
                    'app = typer.Typer(help="CLI application")\n\n\n'
                    "@app.command()\n"
                    'def hello(name: str = "world") -> None:\n'
                    '    typer.echo(f"Hello, {name}!")\n\n\n'
                    'if __name__ == "__main__":\n'
                    "    app()\n"
                ),
                "tests/test_cli.py": (
                    "from typer.testing import CliRunner\n"
                    "from cli import app\n\n"
                    "runner = CliRunner()\n\n\n"
                    "def test_hello() -> None:\n"
                    '    result = runner.invoke(app, ["--name", "PyForge"])\n'
                    "    assert result.exit_code == 0\n"
                    '    assert "PyForge" in result.stdout\n'
                ),
            },
        ),
        "datascience": _TemplateSpec(
            info=ProjectTemplateInfo(
                id="datascience",
                name="Data Science (Lab)",
                description="Interactive # %% cell notebook script with NumPy & Pandas.",
                packages=["numpy", "pandas", "pytest"],
                entry_file="analysis.py",
            ),
            files={
                "analysis.py": (
                    "# %%\n"
                    "import statistics\n\n"
                    "samples = [12, 15, 19, 24, 30]\n"
                    'print("Mean:", statistics.mean(samples))\n\n'
                    "# %%\n"
                    'print("Max:", max(samples), "Min:", min(samples))\n'
                ),
                "tests/test_analysis.py": (
                    "def test_samples_non_empty() -> None:\n"
                    "    assert sum([12, 15, 19, 24, 30]) == 100\n"
                ),
            },
        ),
        "ml": _TemplateSpec(
            info=ProjectTemplateInfo(
                id="ml",
                name="ML / AI Lab",
                description=(
                    "Machine learning starter with NumPy, Pandas, scikit-learn & Matplotlib."
                ),
                packages=["numpy", "pandas", "scikit-learn", "matplotlib", "pytest"],
                entry_file="train.py",
            ),
            files={
                "train.py": (
                    "# %%\n"
                    "import numpy as np\n"
                    "import pandas as pd\n\n"
                    'df = pd.DataFrame({"x": [1, 2, 3, 4], "y": [2, 4, 6, 8]})\n'
                    "print(df)\n"
                ),
                "tests/test_train.py": ("def test_placeholder() -> None:\n    assert 1 + 1 == 2\n"),
            },
        ),
        "postgres-api": _TemplateSpec(
            info=ProjectTemplateInfo(
                id="postgres-api",
                name="SQLAlchemy + Postgres API",
                description="FastAPI + SQLAlchemy + psycopg[binary] + Alembic starter.",
                packages=[
                    "fastapi",
                    "uvicorn",
                    "sqlalchemy",
                    "psycopg[binary]",
                    "alembic",
                    "pytest",
                ],
                entry_file="main.py",
            ),
            files={
                "main.py": (
                    "from fastapi import FastAPI\n\n"
                    f'app = FastAPI(title="{project_name}")\n\n\n'
                    '@app.get("/health")\n'
                    "def health() -> dict[str, str]:\n"
                    '    return {"status": "ok"}\n'
                ),
                ".env.example": (
                    "DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app\n"
                ),
                "tests/test_api.py": (
                    "from main import health\n\n\n"
                    "def test_health() -> None:\n"
                    '    assert health() == {"status": "ok"}\n'
                ),
            },
        ),
    }


def _find_python_executable() -> str:
    if not getattr(sys, "frozen", False):
        return sys.executable
    for candidate in ("python3", "python"):
        found = shutil.which(candidate)
        if found:
            return found
    return sys.executable


def _venv_python(venv_dir: Path) -> Path:
    if os.name == "nt":
        return venv_dir / "Scripts" / "python.exe"
    return venv_dir / "bin" / "python"


class ProjectScaffoldError(ValueError):
    """Raised when a new project request has invalid path or name."""


class ProjectScaffoldService:
    """Creates new Python projects with .venv, frameworks, docs, and git."""

    def list_templates(self) -> list[ProjectTemplateInfo]:
        return [spec.info for spec in _build_templates("my-project").values()]

    async def _run(
        self,
        cmd: list[str],
        cwd: Path,
        timeout: float = 120.0,
    ) -> tuple[int, str]:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            cwd=str(cwd),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=timeout)
        return proc.returncode or 0, stdout.decode("utf-8", errors="replace").strip()

    async def create_project(
        self, req: WorkspaceCreateRequest
    ) -> tuple[Path, list[str], list[str], list[str]]:
        name = req.name.strip()
        if not name or name in {".", ".."} or any(sep in name for sep in ("/", "\\")):
            raise ProjectScaffoldError("Project name must be a valid folder name.")

        parent = Path(req.parent_dir).expanduser().resolve()
        if not parent.exists() or not parent.is_dir():
            raise ProjectScaffoldError(f"Parent directory not found: {req.parent_dir}")

        target = parent / name
        if target.exists() and any(target.iterdir()):
            raise ProjectScaffoldError(f"Target folder already exists and is not empty: {target}")

        templates = _build_templates(name)
        spec = templates.get(req.framework)
        if spec is None:
            raise ProjectScaffoldError(f"Unsupported framework: {req.framework}")

        target.mkdir(parents=True, exist_ok=True)
        created_files: list[str] = []
        steps: list[str] = []
        warnings: list[str] = []

        # 1. pyproject.toml + starter files
        deps_lines = ", ".join(f'"{pkg}"' for pkg in spec.info.packages)
        pyproject = (
            "[project]\n"
            f'name = "{_slug_package(name)}"\n'
            'version = "0.1.0"\n'
            f'description = "{name} ({spec.info.name})"\n'
            'requires-python = ">=3.11"\n'
            f"dependencies = [{deps_lines}]\n"
        )
        all_files: dict[str, str] = {"pyproject.toml": pyproject, **spec.files}
        if req.create_readme:
            all_files["README.md"] = (
                f"# {name}\n\n"
                f"Created with **PyForge** ({spec.info.name} template).\n\n"
                "## Quick Start\n\n"
                "```bash\n"
                f"python {spec.info.entry_file}\n"
                "```\n"
            )
        if req.create_gitignore:
            all_files[".gitignore"] = _PYTHON_GITIGNORE

        for rel_path, content in all_files.items():
            dest = target / rel_path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(content, encoding="utf-8")
            created_files.append(rel_path)
        steps.append(f"Scaffolded {spec.info.name} files ({len(created_files)} files)")

        # 2. Virtual environment + latest pip + framework dependencies
        if req.create_venv:
            venv_dir = target / ".venv"
            base_python = _find_python_executable()
            rc, out = await self._run([base_python, "-m", "venv", str(venv_dir)], target)
            if rc != 0:
                warnings.append(f"Could not create .venv: {out or 'venv failed'}")
            else:
                steps.append("Created .venv virtual environment")
                vpy = _venv_python(venv_dir)
                if req.upgrade_pip:
                    try:
                        prc, pout = await self._run(
                            [str(vpy), "-m", "pip", "install", "--upgrade", "pip"],
                            target,
                        )
                        if prc == 0:
                            steps.append("Upgraded pip to latest version")
                        else:
                            tail = pout.splitlines()[-1] if pout else "failed"
                            warnings.append(f"pip upgrade skipped: {tail}")
                    except TimeoutError:
                        warnings.append("pip upgrade timed out")

                if req.install_framework_deps and spec.info.packages:
                    try:
                        irc, iout = await self._run(
                            [str(vpy), "-m", "pip", "install", *spec.info.packages],
                            target,
                            timeout=180.0,
                        )
                        if irc == 0:
                            steps.append(f"Installed packages: {', '.join(spec.info.packages)}")
                        else:
                            tail = iout.splitlines()[-1] if iout else "failed"
                            warnings.append(f"Package install had errors: {tail}")
                    except TimeoutError:
                        warnings.append("Framework package installation timed out")

        # 3. Git & optional GitHub repository
        if req.init_git:
            git_bin = shutil.which("git")
            if not git_bin:
                warnings.append("git is not installed on PATH; skipped git init")
            else:
                grc, gout = await self._run([git_bin, "init"], target, timeout=20.0)
                if grc == 0:
                    steps.append("Initialized Git repository")
                    await self._run([git_bin, "add", "-A"], target, timeout=20.0)
                    crc, _ = await self._run(
                        [git_bin, "commit", "-m", "chore: initial project setup"],
                        target,
                        timeout=20.0,
                    )
                    if crc == 0:
                        steps.append("Created initial Git commit")
                    else:
                        warnings.append(
                            "Git initialized; initial commit skipped "
                            "(configure git user.name and user.email)"
                        )
                    if req.github_remote_url and req.github_remote_url.strip():
                        await self._run(
                            [git_bin, "remote", "add", "origin", req.github_remote_url.strip()],
                            target,
                            timeout=20.0,
                        )
                        steps.append("Added origin remote")
                    if req.create_github_repo:
                        gh_bin = shutil.which("gh")
                        if not gh_bin:
                            warnings.append(
                                "GitHub CLI (gh) not installed; run `gh auth login` to push"
                            )
                        else:
                            vis = "--private" if req.github_private else "--public"
                            gh_cmd = [
                                gh_bin,
                                "repo",
                                "create",
                                name,
                                vis,
                                "--source=.",
                                "--remote=origin",
                                "--push",
                            ]
                            ghrc, ghout = await self._run(gh_cmd, target, timeout=60.0)
                            if ghrc == 0:
                                steps.append(f"Created & pushed GitHub repo ({name})")
                            else:
                                tail = ghout.splitlines()[-1] if ghout else "run gh auth login"
                                warnings.append(f"GitHub repo creation skipped: {tail}")
                else:
                    warnings.append(f"git init failed: {gout}")

        return target, created_files, steps, warnings
