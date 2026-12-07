"""Pydantic v2 data contracts shared across REST and WebSocket endpoints."""

from typing import Any, Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    version: str
    workspace: str | None = None


class ToolHealthItem(BaseModel):
    name: str
    available: bool
    version: str | None = None
    hint: str = ""


class WorkspaceOpenRequest(BaseModel):
    path: str = Field(..., min_length=1)


class WorkspaceInfo(BaseModel):
    path: str
    name: str
    active_env: str | None = None


class RecentWorkspace(BaseModel):
    path: str
    name: str
    last_opened: str


class FileNode(BaseModel):
    name: str
    path: str
    kind: Literal["file", "directory"]
    size: int | None = None
    has_children: bool = False


class FileTreeResponse(BaseModel):
    root: str
    relative_path: str
    entries: list[FileNode]


class FileContentResponse(BaseModel):
    path: str
    content: str
    mtime: float
    size: int


class FileWriteRequest(BaseModel):
    path: str = Field(..., min_length=1)
    content: str
    expected_mtime: float | None = None


class FileWriteResponse(BaseModel):
    path: str
    mtime: float
    size: int


class FileOpRequest(BaseModel):
    op: Literal["create_file", "create_dir", "rename", "delete"]
    path: str = Field(..., min_length=1)
    new_path: str | None = None


class FileOpResponse(BaseModel):
    ok: bool = True
    op: str
    path: str
    new_path: str | None = None


class PythonEnvInfo(BaseModel):
    id: str
    name: str
    executable: str
    version: str
    kind: Literal["uv", "venv", "poetry", "conda", "system"]
    is_active: bool = False


class EnvSelectRequest(BaseModel):
    executable: str = Field(..., min_length=1)


class EnvPackageInfo(BaseModel):
    name: str
    version: str


class EnvPackagesResponse(BaseModel):
    executable: str
    packages: list[EnvPackageInfo] = Field(default_factory=list)


class EnvPackageInstallRequest(BaseModel):
    package: str = Field(..., min_length=1, max_length=200)


class StackPresetInfo(BaseModel):
    id: str
    name: str
    category: str
    description: str
    packages: list[str] = Field(default_factory=list)


class StackPresetInstallRequest(BaseModel):
    preset_id: str = Field(..., min_length=1, max_length=64)


class EnvPackageInstallResponse(BaseModel):
    ok: bool
    package: str
    output: str


class CatalogPackageInfo(BaseModel):
    name: str
    category: str
    description: str
    installed: bool = False
    installed_version: str | None = None


class RunStartRequest(BaseModel):
    mode: Literal["file", "module", "pytest"] = "file"
    target: str = Field(..., min_length=1)
    args: list[str] = Field(default_factory=list)
    cwd: str | None = None
    env_file: str | None = None


class RunConfig(BaseModel):
    id: str
    name: str = Field(..., min_length=1, max_length=120)
    mode: Literal["file", "module", "pytest"] = "file"
    target: str = Field(..., min_length=1)
    args: list[str] = Field(default_factory=list)
    cwd: str | None = None
    env_file: str | None = None


class RunConfigUpsertRequest(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=120)
    mode: Literal["file", "module", "pytest"] = "file"
    target: str = Field(..., min_length=1)
    args: list[str] = Field(default_factory=list)
    cwd: str | None = None
    env_file: str | None = None


class RunConfigsResponse(BaseModel):
    configs: list[RunConfig] = Field(default_factory=list)


class RunSessionInfo(BaseModel):
    run_id: str
    mode: str
    target: str
    command: list[str]
    status: Literal["running", "finished", "stopped", "error"]
    exit_code: int | None = None


class JsonRpcNotification(BaseModel):
    jsonrpc: Literal["2.0"] = "2.0"
    method: str
    params: dict[str, Any] = Field(default_factory=dict)


class LintDiagnostic(BaseModel):
    code: str
    message: str
    severity: Literal["error", "warning"] = "warning"
    line: int
    col: int
    end_line: int
    end_col: int
    fixable: bool = False


class RuffCheckRequest(BaseModel):
    path: str = Field(..., min_length=1)
    content: str


class RuffCheckResponse(BaseModel):
    path: str
    diagnostics: list[LintDiagnostic]
    available: bool = True


class RuffFormatRequest(BaseModel):
    path: str = Field(..., min_length=1)
    content: str


class RuffFormatResponse(BaseModel):
    path: str
    content: str
    changed: bool
    available: bool = True


class RuffFixRequest(BaseModel):
    path: str = Field(..., min_length=1)
    content: str


class RuffFixResponse(BaseModel):
    path: str
    content: str
    changed: bool
    diagnostics: list[LintDiagnostic] = Field(default_factory=list)
    available: bool = True


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
    case_sensitive: bool = False
    is_regex: bool = False
    max_results: int = Field(default=200, ge=1, le=1000)


class SearchMatch(BaseModel):
    path: str
    line: int
    col: int
    text: str


class SearchResponse(BaseModel):
    query: str
    matches: list[SearchMatch]
    truncated: bool = False
    engine: Literal["ripgrep", "python"]


class SearchReplaceRequest(BaseModel):
    query: str = Field(..., min_length=1)
    replace: str = ""
    case_sensitive: bool = False
    is_regex: bool = False
    paths: list[str] | None = None


class SearchReplaceFileResult(BaseModel):
    path: str
    replacements: int


class SearchReplaceResponse(BaseModel):
    query: str
    replace: str
    files_changed: int
    total_replacements: int
    results: list[SearchReplaceFileResult]


class FileIndexResponse(BaseModel):
    files: list[str]
    truncated: bool = False


class LspStatusResponse(BaseModel):
    language: str
    server: str
    available: bool
    running: bool
    root_uri: str | None = None
    python_path: str | None = None


class LspServerConfig(BaseModel):
    language: str = Field(..., min_length=1, max_length=40)
    command: str = Field(..., min_length=1)
    args: list[str] = Field(default_factory=list)
    extensions: list[str] = Field(default_factory=list)
    enabled: bool = True
    builtin: bool = False


class LspServerStatusInfo(LspServerConfig):
    available: bool = False
    running: bool = False


class LspServersResponse(BaseModel):
    servers: list[LspServerStatusInfo]


class LspServersUpdateRequest(BaseModel):
    servers: list[LspServerConfig]


class TerminalStartRequest(BaseModel):
    cols: int = Field(default=100, ge=20, le=400)
    rows: int = Field(default=24, ge=5, le=200)
    cwd: str | None = None


class TerminalSessionInfo(BaseModel):
    term_id: str
    shell: str
    cwd: str
    active_env: str | None = None
    virtual_env: str | None = None
    status: Literal["running", "exited", "closed"]
    exit_code: int | None = None


class DebugBreakpointSpec(BaseModel):
    line: int = Field(..., ge=1)
    condition: str | None = None
    log_message: str | None = None


class DebugStartRequest(BaseModel):
    target: str = Field(..., min_length=1)
    args: list[str] = Field(default_factory=list)
    cwd: str | None = None
    env_file: str | None = None
    breakpoints: dict[str, list[int]] = Field(default_factory=dict)
    breakpoint_specs: dict[str, list[DebugBreakpointSpec]] = Field(default_factory=dict)
    stop_on_entry: bool = False
    just_my_code: bool = True


class DebugStackFrame(BaseModel):
    id: int
    name: str
    path: str | None = None
    full_path: str | None = None
    line: int
    col: int = 1


class DebugScope(BaseModel):
    name: str
    variables_reference: int
    expensive: bool = False


class DebugVariable(BaseModel):
    name: str
    value: str
    type: str = ""
    variables_reference: int = 0


class DebugSessionInfo(BaseModel):
    session_id: str
    target: str
    python_path: str
    status: Literal["starting", "running", "paused", "terminated", "error"]
    thread_id: int | None = None
    exit_code: int | None = None
    top_frame: DebugStackFrame | None = None


class DebugActionRequest(BaseModel):
    action: Literal["continue", "next", "stepIn", "stepOut", "pause", "stop"]


class DebugBreakpointsRequest(BaseModel):
    path: str = Field(..., min_length=1)
    lines: list[int] = Field(default_factory=list)
    breakpoints: list[DebugBreakpointSpec] | None = None


class DebugBreakpointsResponse(BaseModel):
    path: str
    verified_lines: list[int]


class DebugEvaluateRequest(BaseModel):
    expression: str = Field(..., min_length=1)
    frame_id: int | None = None


class DebugEvaluateResponse(BaseModel):
    result: str
    type: str = ""
    variables_reference: int = 0


class GitFileChange(BaseModel):
    path: str
    index_status: str
    worktree_status: str
    staged: bool
    unstaged: bool
    untracked: bool


class GitStatusResponse(BaseModel):
    is_repo: bool
    branch: str | None = None
    ahead: int = 0
    behind: int = 0
    changes: list[GitFileChange] = Field(default_factory=list)


class GitDiffResponse(BaseModel):
    path: str
    staged: bool
    diff: str
    is_untracked: bool = False


class GitPathsRequest(BaseModel):
    paths: list[str] = Field(default_factory=list)


class GitCommitRequest(BaseModel):
    message: str = Field(..., min_length=1)


class GitCommitResponse(BaseModel):
    sha: str
    short_sha: str
    message: str


class GitBranchInfo(BaseModel):
    name: str
    is_current: bool


class GitCheckoutRequest(BaseModel):
    branch: str = Field(..., min_length=1)
    create: bool = False


class GitCommitEntry(BaseModel):
    sha: str
    short_sha: str
    subject: str
    author: str
    relative_date: str


class GitSyncResponse(BaseModel):
    output: str
    status: GitStatusResponse


class GitStageHunkRequest(BaseModel):
    patch: str = Field(..., min_length=1)
    reverse: bool = False


class GitBlameLine(BaseModel):
    line: int
    sha: str
    short_sha: str
    author: str
    author_time: int
    summary: str


class GitBlameResponse(BaseModel):
    path: str
    lines: list[GitBlameLine] = Field(default_factory=list)


class ScratchpadExecRequest(BaseModel):
    code: str = Field(..., min_length=1)
    label: str | None = None


class ScratchpadVar(BaseModel):
    name: str
    type: str
    repr: str


class ScratchpadTableOutput(BaseModel):
    columns: list[str] = Field(default_factory=list)
    rows: list[list[str]] = Field(default_factory=list)
    total_rows: int = 0


class ScratchpadExecResponse(BaseModel):
    exec_count: int
    stdout: str = ""
    stderr: str = ""
    result: str | None = None
    error: str | None = None
    duration_ms: float = 0.0
    variables: list[ScratchpadVar] = Field(default_factory=list)
    rich_table: ScratchpadTableOutput | None = None
    rich_images: list[str] = Field(default_factory=list)


class ScratchpadStatusResponse(BaseModel):
    running: bool
    python_path: str | None = None
    exec_count: int = 0
    variables: list[ScratchpadVar] = Field(default_factory=list)


class PluginCommandInfo(BaseModel):
    id: str
    title: str
    description: str = ""


class PluginInfo(BaseModel):
    id: str
    name: str
    version: str
    api_version: str = "1.0"
    description: str = ""
    author: str = ""
    source: Literal["builtin", "workspace"] = "builtin"
    enabled: bool = True
    loaded: bool = False
    error: str | None = None
    commands: list[PluginCommandInfo] = Field(default_factory=list)


class PluginToggleRequest(BaseModel):
    enabled: bool


class PluginRunRequest(BaseModel):
    active_file: str | None = None
    active_content: str | None = None


class PluginResultItem(BaseModel):
    title: str
    subtitle: str = ""
    path: str | None = None
    line: int | None = None


class PluginCommandResponse(BaseModel):
    plugin_id: str
    command_id: str
    summary: str
    items: list[PluginResultItem] = Field(default_factory=list)
    output: str = ""


class PluginInstallRequest(BaseModel):
    source: str = Field(..., min_length=1, max_length=2000)


class PluginUninstallResponse(BaseModel):
    uninstalled: bool
    plugin_id: str


class PluginStatusWidgetSchema(BaseModel):
    plugin_id: str
    label: str
    tooltip: str = ""


class PluginThemeSchema(BaseModel):
    plugin_id: str
    id: str
    name: str
    appearance: Literal["dark", "light"] = "dark"
    background: str = "#0F1115"
    foreground: str = "#E6E9F0"
    accent: str = "#F59E0B"


class PluginLifecycleEventRequest(BaseModel):
    event: Literal["file_open", "file_save"]
    path: str = Field(..., min_length=1)
    content: str | None = None


class PluginLifecycleEventResponse(BaseModel):
    triggered: int = 0
    messages: list[str] = Field(default_factory=list)


class UserSettings(BaseModel):
    format_on_save: bool = True
    auto_save: bool = False
    auto_save_delay_ms: int = Field(default=1200, ge=300, le=10000)
    font_size: int = Field(default=13, ge=11, le=22)
    theme: str = "minimal-forge-dark"
    keymap_preset: Literal["default", "vscode", "pycharm", "vim"] = "default"
    crash_reporting_enabled: bool = False
    auto_check_updates: bool = True


class CrashReportCreate(BaseModel):
    source: Literal["frontend", "backend"] = "frontend"
    message: str = Field(min_length=1, max_length=4000)
    stack: str = Field(default="", max_length=16000)
    context: dict[str, str] = Field(default_factory=dict)


class CrashReportEntry(BaseModel):
    id: str
    timestamp: str
    source: Literal["frontend", "backend"]
    message: str
    stack: str = ""
    context: dict[str, str] = Field(default_factory=dict)


class CrashReportsResponse(BaseModel):
    enabled: bool
    log_path: str
    reports: list[CrashReportEntry] = Field(default_factory=list)


class CrashReportRecordResponse(BaseModel):
    recorded: bool
    entry: CrashReportEntry | None = None


class UpdateCheckResponse(BaseModel):
    current_version: str
    latest_version: str | None = None
    update_available: bool = False
    release_url: str | None = None
    release_notes: str | None = None
    checked_at: str
    error: str | None = None


class WorkspaceSessionState(BaseModel):
    open_tabs: list[str] = Field(default_factory=list)
    active_tab: str | None = None
    breakpoints: dict[str, list[int]] = Field(default_factory=dict)
    sidebar_view: Literal["explorer", "search", "git", "debug", "tests", "plugins", "packages"] = (
        "explorer"
    )
    drawer_open: bool = False
    drawer_tab: Literal["run", "scratchpad", "terminal"] = "run"


class PytestTestCase(BaseModel):
    node_id: str
    name: str
    file: str
    line: int | None = None
    outcome: Literal["idle", "passed", "failed", "skipped", "error"] = "idle"
    duration_ms: float | None = None
    message: str | None = None
    traceback_file: str | None = None
    traceback_line: int | None = None


class PytestDiscoverResponse(BaseModel):
    available: bool = True
    tests: list[PytestTestCase] = Field(default_factory=list)
    error: str | None = None


class PytestRunRequest(BaseModel):
    node_ids: list[str] = Field(default_factory=list)


class PytestRunResponse(BaseModel):
    available: bool = True
    exit_code: int = 0
    passed: int = 0
    failed: int = 0
    skipped: int = 0
    errors: int = 0
    duration_ms: float = 0.0
    results: list[PytestTestCase] = Field(default_factory=list)
    raw_output: str = ""


ProjectFrameworkId = Literal[
    "python",
    "fastapi",
    "flask",
    "django",
    "typer",
    "datascience",
    "ml",
    "postgres-api",
]


class ProjectTemplateInfo(BaseModel):
    id: ProjectFrameworkId
    name: str
    description: str
    packages: list[str] = Field(default_factory=list)
    entry_file: str


class WorkspaceCreateRequest(BaseModel):
    parent_dir: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1, max_length=120)
    framework: ProjectFrameworkId = "python"
    create_venv: bool = True
    upgrade_pip: bool = True
    install_framework_deps: bool = True
    create_readme: bool = True
    create_gitignore: bool = True
    init_git: bool = True
    create_github_repo: bool = False
    github_private: bool = True
    github_remote_url: str | None = None


class WorkspaceCreateResponse(BaseModel):
    workspace: WorkspaceInfo
    created_files: list[str] = Field(default_factory=list)
    steps: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class RuffWorkspaceResponse(BaseModel):
    available: bool = True
    fixed: bool = False
    issue_count: int = 0
    output: str = ""


class RequirementsExportResponse(BaseModel):
    ok: bool
    path: str
    count: int = 0


class AiExplainRequest(BaseModel):
    error_text: str = Field(..., min_length=1, max_length=12000)
    code_context: str = ""
    provider: Literal["ollama", "openai"] = "ollama"
    model: str = "llama3.2"
    base_url: str = ""
    api_key: str = ""


class AiExplainResponse(BaseModel):
    ok: bool
    explanation: str = ""
    model: str = ""
    error: str | None = None


class DbTableInfo(BaseModel):
    name: str
    row_count: int
    columns: list[str] = Field(default_factory=list)


class DbQueryRequest(BaseModel):
    path: str = Field(..., min_length=1)
    sql: str = Field(..., min_length=1, max_length=8000)


class DbQueryResponse(BaseModel):
    ok: bool
    columns: list[str] = Field(default_factory=list)
    rows: list[list[str | int | float | bool | None]] = Field(default_factory=list)
    row_count: int = 0
    error: str | None = None


class DbConnectionInfo(BaseModel):
    id: str
    name: str
    dsn_masked: str
    host: str = "localhost"
    port: int = 5432
    database: str = "postgres"
    username: str = "postgres"
    ssl_mode: str = "prefer"
    source: Literal["saved", "env", "compose"] = "saved"


class DbConnectionCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    dsn: str = Field(..., min_length=1, max_length=2000)
    ssl_mode: str = Field(default="prefer", max_length=32)


class DbPostgresTestRequest(BaseModel):
    connection_id: str | None = None
    dsn: str | None = Field(default=None, max_length=2000)
    ssl_mode: str = Field(default="prefer", max_length=32)


class DbPostgresTestResponse(BaseModel):
    ok: bool
    server_version: str | None = None
    error: str | None = None


class DbPostgresTablesRequest(BaseModel):
    connection_id: str | None = None
    dsn: str | None = Field(default=None, max_length=2000)
    ssl_mode: str = Field(default="prefer", max_length=32)


class DbPostgresQueryRequest(BaseModel):
    connection_id: str | None = None
    dsn: str | None = Field(default=None, max_length=2000)
    ssl_mode: str = Field(default="prefer", max_length=32)
    sql: str = Field(..., min_length=1, max_length=8000)
    allow_write: bool = False


class HttpTestRequest(BaseModel):
    method: Literal["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] = "GET"
    url: str = Field(..., min_length=1, max_length=4000)
    headers: dict[str, str] = Field(default_factory=dict)
    body: str = ""
    timeout_s: float = Field(default=15.0, ge=1.0, le=60.0)


class HttpTestResponse(BaseModel):
    ok: bool
    status_code: int | None = None
    elapsed_ms: float = 0.0
    headers: dict[str, str] = Field(default_factory=dict)
    body: str = ""
    error: str | None = None


class FileCoverageInfo(BaseModel):
    path: str
    covered_lines: int
    total_lines: int
    percent: float
    missing_lines: list[int] = Field(default_factory=list)


class PytestCoverageResponse(BaseModel):
    ok: bool
    overall_percent: float = 0.0
    files: list[FileCoverageInfo] = Field(default_factory=list)
    error: str | None = None


class DockerContainerInfo(BaseModel):
    id: str
    name: str
    image: str
    status: str
    state: str = ""
    ports: str = ""


class DockerStatusResponse(BaseModel):
    available: bool = True
    has_compose: bool = False
    containers: list[DockerContainerInfo] = Field(default_factory=list)
    error: str | None = None


class DockerActionResponse(BaseModel):
    ok: bool
    output: str = ""


class GitProviderAccount(BaseModel):
    provider: Literal["github", "gitlab"]
    base_url: str
    username: str
    name: str = ""
    avatar_url: str = ""
    connected: bool = True


class GitAccountsResponse(BaseModel):
    accounts: list[GitProviderAccount] = Field(default_factory=list)


class GitAccountConnectRequest(BaseModel):
    provider: Literal["github", "gitlab"]
    token: str = Field(min_length=1)
    base_url: str | None = None


class GitCreateRemoteRepoRequest(BaseModel):
    provider: Literal["github", "gitlab"]
    name: str = Field(min_length=1, max_length=100)
    private: bool = True
    description: str = ""
    set_origin: bool = True


class GitCreateRemoteRepoResponse(BaseModel):
    provider: str
    html_url: str
    clone_url: str
    remote_configured: bool = False
