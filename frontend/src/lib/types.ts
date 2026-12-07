export interface HealthResponse {
  status: "ok";
  version: string;
  workspace: string | null;
}

export interface ToolHealthItem {
  name: string;
  available: boolean;
  version: string | null;
  hint: string;
}

export interface WorkspaceInfo {
  path: string;
  name: string;
  active_env: string | null;
}

export interface RecentWorkspace {
  path: string;
  name: string;
  last_opened: string;
}

export interface FileNode {
  name: string;
  path: string;
  kind: "file" | "directory";
  size: number | null;
  has_children: boolean;
}

export interface FileTreeResponse {
  root: string;
  relative_path: string;
  entries: FileNode[];
}

export interface FileContentResponse {
  path: string;
  content: string;
  mtime: number;
  size: number;
}

export interface FileWriteResponse {
  path: string;
  mtime: number;
  size: number;
}

export type FileOpKind = "create_file" | "create_dir" | "rename" | "delete";

export interface FileOpResponse {
  ok: boolean;
  op: FileOpKind;
  path: string;
  new_path: string | null;
}

export interface PythonEnvInfo {
  id: string;
  name: string;
  executable: string;
  version: string;
  kind: "uv" | "venv" | "poetry" | "conda" | "system";
  is_active: boolean;
}

export interface EnvPackageInfo {
  name: string;
  version: string;
}

export interface EnvPackagesResponse {
  executable: string;
  packages: EnvPackageInfo[];
}

export interface EnvPackageInstallResponse {
  ok: boolean;
  package: string;
  output: string;
}

export interface CatalogPackageInfo {
  name: string;
  category: string;
  description: string;
  installed: boolean;
  installed_version: string | null;
}

export type RunMode = "file" | "module" | "pytest";

export interface RunSessionInfo {
  run_id: string;
  mode: string;
  target: string;
  command: string[];
  status: "running" | "finished" | "stopped" | "error";
  exit_code: number | null;
}

export interface RunConfig {
  id: string;
  name: string;
  mode: RunMode;
  target: string;
  args: string[];
  cwd: string | null;
  env_file: string | null;
}

export interface RunConfigUpsertRequest {
  id?: string | null;
  name: string;
  mode: RunMode;
  target: string;
  args: string[];
  cwd?: string | null;
  env_file?: string | null;
}

export interface RunConfigsResponse {
  configs: RunConfig[];
}

export type RunStreamEvent =
  | { type: "output"; stream: "stdout" | "stderr"; data: string }
  | { type: "exit"; status: string; exit_code: number | null }
  | { type: "error"; message: string };

export interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params: Record<string, unknown>;
}

export interface LintDiagnostic {
  code: string;
  message: string;
  severity: "error" | "warning";
  line: number;
  col: number;
  end_line: number;
  end_col: number;
  fixable: boolean;
}

export interface RuffCheckResponse {
  path: string;
  diagnostics: LintDiagnostic[];
  available: boolean;
}

export interface RuffFormatResponse {
  path: string;
  content: string;
  changed: boolean;
  available: boolean;
}

export interface RuffFixResponse {
  path: string;
  content: string;
  changed: boolean;
  diagnostics: LintDiagnostic[];
  available: boolean;
}

export interface SearchMatch {
  path: string;
  line: number;
  col: number;
  text: string;
}

export interface SearchResponse {
  query: string;
  matches: SearchMatch[];
  truncated: boolean;
  engine: "ripgrep" | "python";
}

export interface SearchReplaceFileResult {
  path: string;
  replacements: number;
}

export interface SearchReplaceResponse {
  query: string;
  replace: string;
  files_changed: number;
  total_replacements: number;
  results: SearchReplaceFileResult[];
}

export interface FileIndexResponse {
  files: string[];
  truncated: boolean;
}

export interface TerminalSessionInfo {
  term_id: string;
  shell: string;
  cwd: string;
  active_env: string | null;
  virtual_env: string | null;
  status: "running" | "exited" | "closed";
  exit_code: number | null;
}

export type TerminalStreamEvent =
  | { type: "output"; data: string }
  | { type: "exit"; status: string; exit_code: number | null };

export type DebugActionKind = "continue" | "next" | "stepIn" | "stepOut" | "pause" | "stop";

export interface DebugStackFrame {
  id: intOrNumber;
  name: string;
  path: string | null;
  full_path: string | null;
  line: number;
  col: number;
}

type intOrNumber = number;

export interface DebugScope {
  name: string;
  variables_reference: number;
  expensive: boolean;
}

export interface DebugVariable {
  name: string;
  value: string;
  type: string;
  variables_reference: number;
}

export interface DebugBreakpointSpec {
  line: number;
  condition?: string | null;
  log_message?: string | null;
}

export interface DebugSessionInfo {
  session_id: string;
  target: string;
  python_path: string;
  status: "starting" | "running" | "paused" | "terminated" | "error";
  thread_id: number | null;
  exit_code: number | null;
  top_frame: DebugStackFrame | null;
}

export interface DebugEvaluateResponse {
  result: string;
  type: string;
  variables_reference: number;
}

export type DebugStreamEvent =
  | {
      type: "stopped";
      reason: string;
      thread_id: number | null;
      frames: DebugStackFrame[];
      top_frame: DebugStackFrame | null;
    }
  | { type: "continued"; thread_id: number | null }
  | { type: "output"; stream: "stdout" | "stderr"; data: string }
  | { type: "terminated"; exit_code: number | null }
  | { type: "error"; message: string };

export interface GitFileChange {
  path: string;
  index_status: string;
  worktree_status: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
}

export interface GitStatusResponse {
  is_repo: boolean;
  branch: string | null;
  ahead: number;
  behind: number;
  changes: GitFileChange[];
}

export interface GitDiffResponse {
  path: string;
  staged: boolean;
  diff: string;
  is_untracked: boolean;
}

export interface GitCommitResponse {
  sha: string;
  short_sha: string;
  message: string;
}

export interface GitBranchInfo {
  name: string;
  is_current: boolean;
}

export interface GitCommitEntry {
  sha: string;
  short_sha: string;
  subject: string;
  author: string;
  relative_date: string;
}

export interface GitSyncResponse {
  output: string;
  status: GitStatusResponse;
}

export interface GitBlameLine {
  line: number;
  sha: string;
  short_sha: string;
  author: string;
  author_time: number;
  summary: string;
}

export interface GitBlameResponse {
  path: string;
  lines: GitBlameLine[];
}

export interface ScratchpadVar {
  name: string;
  type: string;
  repr: string;
}

export interface ScratchpadTableOutput {
  columns: string[];
  rows: string[][];
  total_rows: number;
}

export interface ScratchpadExecResponse {
  exec_count: number;
  stdout: string;
  stderr: string;
  result: string | null;
  error: string | null;
  duration_ms: number;
  variables: ScratchpadVar[];
  rich_table?: ScratchpadTableOutput | null;
  rich_images?: string[];
}

export interface ScratchpadStatusResponse {
  running: boolean;
  python_path: string | null;
  exec_count: number;
  variables: ScratchpadVar[];
}

export interface PluginCommandInfo {
  id: string;
  title: string;
  description: string;
}

export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  api_version: string;
  description: string;
  author: string;
  source: "builtin" | "workspace";
  enabled: boolean;
  loaded: boolean;
  error: string | null;
  commands: PluginCommandInfo[];
}

export interface PluginResultItem {
  title: string;
  subtitle: string;
  path: string | null;
  line: number | null;
}

export interface PluginCommandResponse {
  plugin_id: string;
  command_id: string;
  summary: string;
  items: PluginResultItem[];
  output: string;
}

export interface PluginStatusWidget {
  plugin_id: string;
  label: string;
  tooltip: string;
}

export interface PluginTheme {
  plugin_id: string;
  id: string;
  name: string;
  appearance: "dark" | "light";
  background: string;
  foreground: string;
  accent: string;
}

export interface PluginLifecycleEventResponse {
  triggered: number;
  messages: string[];
}

export type KeymapPreset = "default" | "vscode" | "pycharm" | "vim";

export interface UserSettings {
  format_on_save: boolean;
  auto_save: boolean;
  auto_save_delay_ms: number;
  font_size: number;
  theme: string;
  keymap_preset: KeymapPreset;
  crash_reporting_enabled: boolean;
  auto_check_updates: boolean;
}

export interface CrashReportEntry {
  id: string;
  timestamp: string;
  source: "frontend" | "backend";
  message: string;
  stack: string;
  context: Record<string, string>;
}

export interface CrashReportsResponse {
  enabled: boolean;
  log_path: string;
  reports: CrashReportEntry[];
}

export interface UpdateCheckResponse {
  current_version: string;
  latest_version: string | null;
  update_available: boolean;
  release_url: string | null;
  release_notes: string | null;
  checked_at: string;
  error: string | null;
}

export interface LspServerConfig {
  language: string;
  command: string;
  args: string[];
  extensions: string[];
  enabled: boolean;
  builtin: boolean;
}

export interface LspServerStatusInfo extends LspServerConfig {
  available: boolean;
  running: boolean;
}

export interface LspServersResponse {
  servers: LspServerStatusInfo[];
}

export interface WorkspaceSessionState {
  open_tabs: string[];
  active_tab: string | null;
  breakpoints: Record<string, number[]>;
  sidebar_view: "explorer" | "search" | "git" | "debug" | "tests" | "plugins" | "packages";
  drawer_open: boolean;
  drawer_tab: "run" | "scratchpad" | "terminal" | "database" | "http" | "docker";
}

export interface PytestTestCase {
  node_id: string;
  name: string;
  file: string;
  line: number | null;
  outcome: "idle" | "passed" | "failed" | "skipped" | "error";
  duration_ms: number | null;
  message: string | null;
  traceback_file: string | null;
  traceback_line: number | null;
}

export interface PytestDiscoverResponse {
  available: boolean;
  tests: PytestTestCase[];
  error: string | null;
}

export interface PytestRunResponse {
  available: boolean;
  exit_code: number;
  passed: number;
  failed: number;
  skipped: number;
  errors: number;
  duration_ms: number;
  results: PytestTestCase[];
  raw_output: string;
}

export type ProjectFrameworkId =
  | "python"
  | "fastapi"
  | "flask"
  | "django"
  | "typer"
  | "datascience"
  | "ml"
  | "postgres-api";

export interface StackPresetInfo {
  id: string;
  name: string;
  category: string;
  description: string;
  packages: string[];
}

export interface ProjectTemplateInfo {
  id: ProjectFrameworkId;
  name: string;
  description: string;
  packages: string[];
  entry_file: string;
}

export interface WorkspaceCreateRequest {
  parent_dir: string;
  name: string;
  framework: ProjectFrameworkId;
  create_venv: boolean;
  upgrade_pip: boolean;
  install_framework_deps: boolean;
  create_readme: boolean;
  create_gitignore: boolean;
  init_git: boolean;
  create_github_repo: boolean;
  github_private: boolean;
  github_remote_url?: string | null;
}

export interface WorkspaceCreateResponse {
  workspace: WorkspaceInfo;
  created_files: string[];
  steps: string[];
  warnings: string[];
}

export interface RuffWorkspaceResponse {
  available: boolean;
  fixed: boolean;
  issue_count: number;
  output: string;
}

export interface RequirementsExportResponse {
  ok: boolean;
  path: string;
  count: number;
}

export interface AiExplainRequest {
  error_text: string;
  code_context?: string;
  provider: "ollama" | "openai";
  model: string;
  base_url?: string;
  api_key?: string;
}

export interface AiExplainResponse {
  ok: boolean;
  explanation: string;
  model: string;
  error: string | null;
}

export interface DbTableInfo {
  name: string;
  row_count: number;
  columns: string[];
}

export interface DbQueryResponse {
  ok: boolean;
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  row_count: number;
  error: string | null;
}

export interface DbConnectionInfo {
  id: string;
  name: string;
  dsn_masked: string;
  host: string;
  port: number;
  database: string;
  username: string;
  ssl_mode: string;
  source: "saved" | "env" | "compose";
}

export interface DbPostgresTestResponse {
  ok: boolean;
  server_version: string | null;
  error: string | null;
}

export interface HttpTestRequest {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
  url: string;
  headers: Record<string, string>;
  body: string;
  timeout_s?: number;
}

export interface HttpTestResponse {
  ok: boolean;
  status_code: number | null;
  elapsed_ms: number;
  headers: Record<string, string>;
  body: string;
  error: string | null;
}

export interface FileCoverageInfo {
  path: string;
  covered_lines: number;
  total_lines: number;
  percent: number;
  missing_lines: number[];
}

export interface PytestCoverageResponse {
  ok: boolean;
  overall_percent: number;
  files: FileCoverageInfo[];
  error: string | null;
}

export interface DockerContainerInfo {
  id: string;
  name: string;
  image: string;
  status: string;
  state: string;
  ports: string;
}

export interface DockerStatusResponse {
  available: boolean;
  has_compose: boolean;
  containers: DockerContainerInfo[];
  error: string | null;
}

export interface DockerActionResponse {
  ok: boolean;
  output: string;
}

export type GitProvider = "github" | "gitlab";

export interface GitProviderAccount {
  provider: GitProvider;
  base_url: string;
  username: string;
  name: string;
  avatar_url: string;
  connected: boolean;
}

export interface GitCreateRemoteRepoResponse {
  provider: string;
  html_url: string;
  clone_url: string;
  remote_configured: boolean;
}
