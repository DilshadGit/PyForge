import type {
  AiExplainRequest,
  AiExplainResponse,
  CatalogPackageInfo,
  CrashReportsResponse,
  DbConnectionInfo,
  DbPostgresTestResponse,
  DbQueryResponse,
  DbTableInfo,
  DebugActionKind,
  DebugBreakpointSpec,
  DebugEvaluateResponse,
  DebugScope,
  DebugSessionInfo,
  DebugStackFrame,
  DebugVariable,
  DockerActionResponse,
  DockerStatusResponse,
  EnvPackageInstallResponse,
  EnvPackagesResponse,
  FileContentResponse,
  FileIndexResponse,
  FileOpKind,
  FileOpResponse,
  FileTreeResponse,
  FileWriteResponse,
  GitBlameResponse,
  GitBranchInfo,
  GitCommitEntry,
  GitCommitResponse,
  GitCreateRemoteRepoResponse,
  GitDiffResponse,
  GitProvider,
  GitProviderAccount,
  GitStatusResponse,
  GitSyncResponse,
  HealthResponse,
  HttpTestRequest,
  HttpTestResponse,
  LspServerConfig,
  LspServersResponse,
  PluginCommandResponse,
  PluginInfo,
  PluginLifecycleEventResponse,
  PluginStatusWidget,
  PluginTheme,
  ProjectTemplateInfo,
  PytestCoverageResponse,
  PytestDiscoverResponse,
  PytestRunResponse,
  PythonEnvInfo,
  RecentWorkspace,
  RequirementsExportResponse,
  RuffCheckResponse,
  RuffFixResponse,
  RuffFormatResponse,
  RuffWorkspaceResponse,
  RunConfig,
  RunConfigsResponse,
  RunConfigUpsertRequest,
  StackPresetInfo,
  ToolHealthItem,
  RunMode,
  RunSessionInfo,
  ScratchpadExecResponse,
  ScratchpadStatusResponse,
  SearchReplaceResponse,
  SearchResponse,
  TerminalSessionInfo,
  UpdateCheckResponse,
  UserSettings,
  WorkspaceCreateRequest,
  WorkspaceCreateResponse,
  WorkspaceInfo,
  WorkspaceSessionState,
} from "./types";

interface ConnectionConfig {
  httpBase: string;
  wsBase: string;
  token: string;
}

const config: ConnectionConfig = {
  httpBase: (import.meta.env.VITE_PYFORGE_API_BASE as string | undefined) ?? "",
  wsBase: (import.meta.env.VITE_PYFORGE_WS_BASE as string | undefined) ?? "",
  token: (import.meta.env.VITE_PYFORGE_TOKEN as string | undefined) ?? "",
};

export function configureBackend(partial: Partial<ConnectionConfig>): void {
  Object.assign(config, partial);
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (config.token) {
    headers.set("Authorization", `Bearer ${config.token}`);
  }

  const response = await fetch(`${config.httpBase}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let detail = response.statusText;
    try {
      const parsed = (await response.json()) as { detail?: string };
      if (parsed.detail) {
        detail = parsed.detail;
      }
    } catch {
      // Ignore JSON parsing errors for plain-text error responses
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

export function buildWsUrl(path: string): string {
  const base =
    config.wsBase ||
    `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
  const url = new URL(`${base}${path}`);
  if (config.token) {
    url.searchParams.set("token", config.token);
  }
  return url.toString();
}

export const pyforgeApi = {
  health: () => request<HealthResponse>("/api/health"),

  getToolsHealth: () => request<ToolHealthItem[]>("/api/health/tools"),

  openWorkspace: (path: string) =>
    request<WorkspaceInfo>("/api/workspace/open", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),

  listProjectTemplates: () => request<ProjectTemplateInfo[]>("/api/workspace/templates"),

  createWorkspace: (payload: WorkspaceCreateRequest) =>
    request<WorkspaceCreateResponse>("/api/workspace/create", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  currentWorkspace: () => request<WorkspaceInfo | null>("/api/workspace/current"),

  recentWorkspaces: () => request<RecentWorkspace[]>("/api/workspace/recent"),

  getFileTree: (path = "", includeHidden = false) => {
    const params = new URLSearchParams();
    if (path) params.set("path", path);
    if (includeHidden) params.set("include_hidden", "true");
    const qs = params.toString();
    return request<FileTreeResponse>(`/api/files/tree${qs ? `?${qs}` : ""}`);
  },

  readFile: (path: string) =>
    request<FileContentResponse>(`/api/files/content?path=${encodeURIComponent(path)}`),

  writeFile: (path: string, content: string, expectedMtime?: number) =>
    request<FileWriteResponse>("/api/files/content", {
      method: "PUT",
      body: JSON.stringify({
        path,
        content,
        expected_mtime: expectedMtime ?? null,
      }),
    }),

  fileOp: (op: FileOpKind, path: string, newPath?: string) =>
    request<FileOpResponse>("/api/files/ops", {
      method: "POST",
      body: JSON.stringify({ op, path, new_path: newPath ?? null }),
    }),

  listEnvs: () => request<PythonEnvInfo[]>("/api/envs"),

  selectEnv: (executable: string) =>
    request<PythonEnvInfo>("/api/envs/select", {
      method: "POST",
      body: JSON.stringify({ executable }),
    }),

  listEnvPackages: () => request<EnvPackagesResponse>("/api/envs/packages"),

  listEnvCatalog: () => request<CatalogPackageInfo[]>("/api/envs/catalog"),

  listEnvPresets: () => request<StackPresetInfo[]>("/api/envs/presets"),

  installEnvPreset: (preset_id: string) =>
    request<EnvPackageInstallResponse>("/api/envs/presets/install", {
      method: "POST",
      body: JSON.stringify({ preset_id }),
    }),

  installEnvPackage: (pkg: string) =>
    request<EnvPackageInstallResponse>("/api/envs/install", {
      method: "POST",
      body: JSON.stringify({ package: pkg }),
    }),

  upgradeEnvPackage: (pkg: string) =>
    request<EnvPackageInstallResponse>("/api/envs/upgrade", {
      method: "POST",
      body: JSON.stringify({ package: pkg }),
    }),

  uninstallEnvPackage: (pkg: string) =>
    request<EnvPackageInstallResponse>("/api/envs/uninstall", {
      method: "POST",
      body: JSON.stringify({ package: pkg }),
    }),

  exportRequirements: () =>
    request<RequirementsExportResponse>("/api/envs/export-requirements", {
      method: "POST",
    }),

  startRun: (
    mode: RunMode,
    target: string,
    args: string[] = [],
    cwd?: string | null,
    envFile?: string | null,
  ) =>
    request<RunSessionInfo>("/api/run/start", {
      method: "POST",
      body: JSON.stringify({
        mode,
        target,
        args,
        cwd: cwd ?? null,
        env_file: envFile ?? null,
      }),
    }),

  listRunConfigs: () => request<RunConfigsResponse>("/api/run/configs"),

  saveRunConfig: (payload: RunConfigUpsertRequest) =>
    request<RunConfig>("/api/run/configs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteRunConfig: (configId: string) =>
    request<{ deleted: boolean }>(`/api/run/configs/${encodeURIComponent(configId)}`, {
      method: "DELETE",
    }),

  stopRun: (runId: string) =>
    request<RunSessionInfo>(`/api/run/stop/${encodeURIComponent(runId)}`, {
      method: "POST",
    }),

  ruffCheck: (path: string, content: string) =>
    request<RuffCheckResponse>("/api/ruff/check", {
      method: "POST",
      body: JSON.stringify({ path, content }),
    }),

  ruffFormat: (path: string, content: string) =>
    request<RuffFormatResponse>("/api/ruff/format", {
      method: "POST",
      body: JSON.stringify({ path, content }),
    }),

  ruffFix: (path: string, content: string) =>
    request<RuffFixResponse>("/api/ruff/fix", {
      method: "POST",
      body: JSON.stringify({ path, content }),
    }),

  ruffWorkspaceCheck: () =>
    request<RuffWorkspaceResponse>("/api/ruff/workspace-check", { method: "POST" }),

  ruffWorkspaceFix: () =>
    request<RuffWorkspaceResponse>("/api/ruff/workspace-fix", { method: "POST" }),

  aiExplainError: (payload: AiExplainRequest) =>
    request<AiExplainResponse>("/api/ai/explain", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listDbFiles: () => request<string[]>("/api/db/files"),

  listDbTables: (path: string) =>
    request<DbTableInfo[]>(`/api/db/tables?path=${encodeURIComponent(path)}`),

  queryDb: (path: string, sql: string) =>
    request<DbQueryResponse>("/api/db/query", {
      method: "POST",
      body: JSON.stringify({ path, sql }),
    }),

  listDbConnections: () => request<DbConnectionInfo[]>("/api/db/connections"),

  saveDbConnection: (name: string, dsn: string, ssl_mode = "prefer") =>
    request<DbConnectionInfo>("/api/db/connections", {
      method: "POST",
      body: JSON.stringify({ name, dsn, ssl_mode }),
    }),

  deleteDbConnection: (connId: string) =>
    request<{ deleted: boolean }>(`/api/db/connections/${encodeURIComponent(connId)}`, {
      method: "DELETE",
    }),

  testPostgresConnection: (payload: { connection_id?: string; dsn?: string; ssl_mode?: string }) =>
    request<DbPostgresTestResponse>("/api/db/postgres/test", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listPostgresTables: (payload: { connection_id?: string; dsn?: string; ssl_mode?: string }) =>
    request<DbTableInfo[]>("/api/db/postgres/tables", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  queryPostgres: (payload: {
    connection_id?: string;
    dsn?: string;
    ssl_mode?: string;
    sql: string;
    allow_write?: boolean;
  }) =>
    request<DbQueryResponse>("/api/db/postgres/query", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  executeHttpTest: (payload: HttpTestRequest) =>
    request<HttpTestResponse>("/api/http/request", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  runTestsCoverage: () =>
    request<PytestCoverageResponse>("/api/tests/coverage", { method: "POST" }),

  dockerStatus: () => request<DockerStatusResponse>("/api/docker/status"),

  dockerContainerAction: (containerId: string, action: "start" | "stop" | "restart" | "logs") =>
    request<DockerActionResponse>(
      `/api/docker/container/${encodeURIComponent(containerId)}/${action}`,
      { method: "POST" },
    ),

  dockerComposeAction: (action: "up" | "down" | "ps") =>
    request<DockerActionResponse>(`/api/docker/compose/${action}`, { method: "POST" }),

  searchWorkspace: (query: string, caseSensitive = false, isRegex = false, maxResults = 200) =>
    request<SearchResponse>("/api/search", {
      method: "POST",
      body: JSON.stringify({
        query,
        case_sensitive: caseSensitive,
        is_regex: isRegex,
        max_results: maxResults,
      }),
    }),

  replaceInWorkspace: (
    query: string,
    replace: string,
    caseSensitive = false,
    isRegex = false,
    paths?: string[],
  ) =>
    request<SearchReplaceResponse>("/api/search/replace", {
      method: "POST",
      body: JSON.stringify({
        query,
        replace,
        case_sensitive: caseSensitive,
        is_regex: isRegex,
        paths: paths ?? null,
      }),
    }),

  listWorkspaceFiles: (limit = 2000) =>
    request<FileIndexResponse>(`/api/search/files?limit=${limit}`),

  startTerminal: (cols = 100, rows = 24, cwd?: string) =>
    request<TerminalSessionInfo>("/api/terminal/start", {
      method: "POST",
      body: JSON.stringify({ cols, rows, cwd: cwd ?? null }),
    }),

  listTerminals: () => request<TerminalSessionInfo[]>("/api/terminal/sessions"),

  closeTerminal: (termId: string) =>
    request<TerminalSessionInfo>(`/api/terminal/close/${encodeURIComponent(termId)}`, {
      method: "POST",
    }),

  startDebug: (
    target: string,
    breakpoints: Record<string, number[]>,
    stopOnEntry = false,
    breakpointSpecs?: Record<string, DebugBreakpointSpec[]>,
  ) =>
    request<DebugSessionInfo>("/api/debug/start", {
      method: "POST",
      body: JSON.stringify({
        target,
        breakpoints,
        breakpoint_specs: breakpointSpecs ?? {},
        stop_on_entry: stopOnEntry,
      }),
    }),

  debugAction: (sessionId: string, action: DebugActionKind) =>
    request<DebugSessionInfo>(`/api/debug/${encodeURIComponent(sessionId)}/action`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),

  syncBreakpoints: (
    sessionId: string,
    path: string,
    lines: number[],
    breakpoints?: DebugBreakpointSpec[],
  ) =>
    request<{ path: string; verified_lines: number[] }>(
      `/api/debug/${encodeURIComponent(sessionId)}/breakpoints`,
      {
        method: "POST",
        body: JSON.stringify({ path, lines, breakpoints: breakpoints ?? null }),
      },
    ),

  getDebugStack: (sessionId: string) =>
    request<DebugStackFrame[]>(`/api/debug/${encodeURIComponent(sessionId)}/stack`),

  getDebugScopes: (sessionId: string, frameId: number) =>
    request<DebugScope[]>(
      `/api/debug/${encodeURIComponent(sessionId)}/scopes?frame_id=${frameId}`,
    ),

  getDebugVariables: (sessionId: string, variablesReference: number) =>
    request<DebugVariable[]>(
      `/api/debug/${encodeURIComponent(sessionId)}/variables?variables_reference=${variablesReference}`,
    ),

  evaluateDebug: (sessionId: string, expression: string, frameId?: number) =>
    request<DebugEvaluateResponse>(`/api/debug/${encodeURIComponent(sessionId)}/evaluate`, {
      method: "POST",
      body: JSON.stringify({ expression, frame_id: frameId ?? null }),
    }),

  gitStatus: () => request<GitStatusResponse>("/api/git/status"),

  gitDiff: (path: string, staged = false) =>
    request<GitDiffResponse>(
      `/api/git/diff?path=${encodeURIComponent(path)}&staged=${staged ? "true" : "false"}`,
    ),

  gitStage: (paths: string[]) =>
    request<GitStatusResponse>("/api/git/stage", {
      method: "POST",
      body: JSON.stringify({ paths }),
    }),

  gitUnstage: (paths: string[]) =>
    request<GitStatusResponse>("/api/git/unstage", {
      method: "POST",
      body: JSON.stringify({ paths }),
    }),

  gitCommit: (message: string) =>
    request<GitCommitResponse>("/api/git/commit", {
      method: "POST",
      body: JSON.stringify({ message }),
    }),

  gitBranches: () => request<GitBranchInfo[]>("/api/git/branches"),

  gitCheckout: (branch: string, create = false) =>
    request<GitStatusResponse>("/api/git/checkout", {
      method: "POST",
      body: JSON.stringify({ branch, create }),
    }),

  gitLog: (limit = 15) => request<GitCommitEntry[]>(`/api/git/log?limit=${limit}`),

  gitPull: () =>
    request<GitSyncResponse>("/api/git/pull", {
      method: "POST",
    }),

  gitPush: () =>
    request<GitSyncResponse>("/api/git/push", {
      method: "POST",
    }),

  gitAccounts: () => request<{ accounts: GitProviderAccount[] }>("/api/git/accounts"),

  connectGitAccount: (provider: GitProvider, token: string, baseUrl?: string) =>
    request<GitProviderAccount>("/api/git/accounts/connect", {
      method: "POST",
      body: JSON.stringify({
        provider,
        token,
        base_url: baseUrl?.trim() ? baseUrl.trim() : null,
      }),
    }),

  disconnectGitAccount: (provider: GitProvider) =>
    request<{ disconnected: boolean }>(`/api/git/accounts/${provider}`, {
      method: "DELETE",
    }),

  createRemoteRepo: (payload: {
    provider: GitProvider;
    name: string;
    private: boolean;
    description?: string;
    set_origin?: boolean;
  }) =>
    request<GitCreateRemoteRepoResponse>("/api/git/accounts/create-repo", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  gitStageHunk: (patch: string, reverse = false) =>
    request<GitStatusResponse>("/api/git/stage-hunk", {
      method: "POST",
      body: JSON.stringify({ patch, reverse }),
    }),

  gitBlame: (path: string) =>
    request<GitBlameResponse>(`/api/git/blame?path=${encodeURIComponent(path)}`),

  scratchpadStatus: () => request<ScratchpadStatusResponse>("/api/scratchpad/status"),

  scratchpadExec: (code: string, label?: string) =>
    request<ScratchpadExecResponse>("/api/scratchpad/exec", {
      method: "POST",
      body: JSON.stringify({ code, label: label ?? null }),
    }),

  scratchpadReset: () =>
    request<ScratchpadStatusResponse>("/api/scratchpad/reset", {
      method: "POST",
    }),

  listPlugins: () => request<PluginInfo[]>("/api/plugins"),

  reloadPlugins: () =>
    request<PluginInfo[]>("/api/plugins/reload", {
      method: "POST",
    }),

  togglePlugin: (pluginId: string, enabled: boolean) =>
    request<PluginInfo>(`/api/plugins/${encodeURIComponent(pluginId)}/toggle`, {
      method: "POST",
      body: JSON.stringify({ enabled }),
    }),

  runPluginCommand: (
    pluginId: string,
    commandId: string,
    activeFile?: string | null,
    activeContent?: string | null,
  ) =>
    request<PluginCommandResponse>(
      `/api/plugins/${encodeURIComponent(pluginId)}/commands/${encodeURIComponent(commandId)}/run`,
      {
        method: "POST",
        body: JSON.stringify({
          active_file: activeFile ?? null,
          active_content: activeContent ?? null,
        }),
      },
    ),

  installPlugin: (source: string) =>
    request<PluginInfo>("/api/plugins/install", {
      method: "POST",
      body: JSON.stringify({ source }),
    }),

  uninstallPlugin: (pluginId: string) =>
    request<{ uninstalled: boolean; plugin_id: string }>(
      `/api/plugins/${encodeURIComponent(pluginId)}`,
      { method: "DELETE" },
    ),

  listPluginWidgets: (activeFile?: string | null) =>
    request<PluginStatusWidget[]>(
      `/api/plugins/widgets${activeFile ? `?active_file=${encodeURIComponent(activeFile)}` : ""}`,
    ),

  listPluginThemes: () => request<PluginTheme[]>("/api/plugins/themes"),

  dispatchPluginEvent: (
    event: "file_open" | "file_save",
    path: string,
    content?: string | null,
  ) =>
    request<PluginLifecycleEventResponse>("/api/plugins/events", {
      method: "POST",
      body: JSON.stringify({ event, path, content: content ?? null }),
    }),

  getSettings: () => request<UserSettings>("/api/settings"),

  saveSettings: (settings: UserSettings) =>
    request<UserSettings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    }),

  getWorkspaceSession: () => request<WorkspaceSessionState>("/api/workspace/session"),

  saveWorkspaceSession: (session: WorkspaceSessionState) =>
    request<WorkspaceSessionState>("/api/workspace/session", {
      method: "PUT",
      body: JSON.stringify(session),
    }),

  getLspServers: () => request<LspServersResponse>("/api/lsp/servers"),

  saveLspServers: (servers: LspServerConfig[]) =>
    request<LspServersResponse>("/api/lsp/servers", {
      method: "PUT",
      body: JSON.stringify({ servers }),
    }),

  getCrashReports: () => request<CrashReportsResponse>("/api/diagnostics/crashes"),

  reportCrash: (
    message: string,
    stack = "",
    context: Record<string, string> = {},
  ) =>
    request<{ recorded: boolean }>("/api/diagnostics/crashes", {
      method: "POST",
      body: JSON.stringify({ source: "frontend", message, stack, context }),
    }),

  clearCrashReports: () =>
    request<CrashReportsResponse>("/api/diagnostics/crashes", {
      method: "DELETE",
    }),

  checkForUpdates: (force = false) =>
    request<UpdateCheckResponse>(`/api/updates/check?force=${force ? "true" : "false"}`),

  discoverTests: () => request<PytestDiscoverResponse>("/api/tests/discover"),

  runStructuredTests: (nodeIds: string[] = []) =>
    request<PytestRunResponse>("/api/tests/run", {
      method: "POST",
      body: JSON.stringify({ node_ids: nodeIds }),
    }),
};
