import {
  BookOpen,
  Bug,
  ChevronDown,
  Columns2,
  Command,
  FilePlus,
  Files,
  Flame,
  FlaskConical,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Package,
  Play,
  Puzzle,
  Rows2,
  Save,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CodeEditor, type EditorJumpTarget } from "./editor/CodeEditor";
import { EditorBreadcrumbs } from "./editor/EditorBreadcrumbs";
import { MarkdownPreview } from "./editor/MarkdownPreview";
import { type BreakpointMeta, DebugPanel } from "./features/debug/DebugPanel";
import { type BuiltinDocId, DocsBookModal } from "./features/docs/DocsBookModal";
import { AiExplainModal } from "./features/diagnostics/AiExplainModal";
import { EnvRibbon } from "./features/env-ribbon/EnvRibbon";
import { PackagesPanel } from "./features/envs/PackagesPanel";
import { FileExplorer } from "./features/explorer/FileExplorer";
import { BranchSwitcher } from "./features/git/BranchSwitcher";
import { DiffViewer } from "./features/git/DiffViewer";
import { GitAccountsModal } from "./features/git/GitAccountsModal";
import { GitPanel } from "./features/git/GitPanel";
import { ProblemsPopover } from "./features/lint/ProblemsPopover";
import { RenameSymbolModal } from "./features/lsp/RenameSymbolModal";
import {
  CommandForge,
  type ForgeCommand,
  type PaletteMode,
} from "./features/palette/CommandForge";
import { PluginsPanel } from "./features/plugins/PluginsPanel";
import { TestExplorerPanel } from "./features/tests/TestExplorerPanel";
import { RunConfigModal } from "./features/runner/RunConfigModal";
import { type OutputChunk } from "./features/runner/RunConsole";
import { type ScratchpadEntry } from "./features/scratchpad/ScratchpadPanel";
import { SearchPanel } from "./features/search/SearchPanel";
import { SettingsModal } from "./features/settings/SettingsModal";
import { BottomDrawer, type BottomDrawerTab } from "./features/terminal/BottomDrawer";
import { NewProjectModal } from "./features/workspace/NewProjectModal";
import { WorkspaceModal } from "./features/workspace/WorkspaceModal";
import { buildWsUrl, pyforgeApi } from "./lib/api";
import {
  applyLspTextEdits,
  type LspConnectionStatus,
  type LspDefinitionTarget,
  type LspReferenceLocation,
  PythonLspClient,
} from "./lib/lspClient";
import { bootstrapTauriBackend, installTauriUpdate, isTauriRuntime } from "./lib/tauriBridge";
import type {
  CrashReportsResponse,
  DebugActionKind,
  DebugSessionInfo,
  DebugStackFrame,
  DebugStreamEvent,
  GitBlameLine,
  GitBranchInfo,
  GitCommitEntry,
  GitDiffResponse,
  GitProviderAccount,
  GitStatusResponse,
  JsonRpcNotification,
  LintDiagnostic,
  LspServerConfig,
  LspServerStatusInfo,
  PluginCommandResponse,
  PluginInfo,
  PluginStatusWidget,
  PluginTheme,
  PytestCoverageResponse,
  PytestRunResponse,
  PytestTestCase,
  PythonEnvInfo,
  RecentWorkspace,
  RunConfig,
  RunConfigUpsertRequest,
  RunMode,
  RunSessionInfo,
  RunStreamEvent,
  ScratchpadVar,
  UpdateCheckResponse,
  UserSettings,
  WorkspaceInfo,
} from "./lib/types";

const DEFAULT_USER_SETTINGS: UserSettings = {
  format_on_save: true,
  auto_save: false,
  auto_save_delay_ms: 1200,
  font_size: 13,
  theme: "minimal-forge-dark",
  keymap_preset: "default",
  crash_reporting_enabled: false,
  auto_check_updates: true,
};

interface OpenTab {
  path: string;
  name: string;
  content: string;
  savedContent: string;
  mtime: number;
}

type SidebarView = "explorer" | "search" | "git" | "debug" | "tests" | "plugins" | "packages";

function basename(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

function isPythonPath(path: string | null): boolean {
  if (!path) return false;
  const lower = path.toLowerCase();
  return lower.endsWith(".py") || lower.endsWith(".pyi");
}

function languageLabel(path: string | null): string {
  if (!path) return "Plain Text";
  const lower = path.toLowerCase();
  if (lower.endsWith(".py") || lower.endsWith(".pyi")) return "Python";
  if (lower.endsWith(".json")) return "JSON";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "Markdown";
  if (lower.endsWith(".toml")) return "TOML";
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) return "YAML";
  if (
    lower.endsWith(".ts") ||
    lower.endsWith(".tsx") ||
    lower.endsWith(".mts") ||
    lower.endsWith(".cts")
  ) {
    return "TypeScript";
  }
  if (
    lower.endsWith(".js") ||
    lower.endsWith(".jsx") ||
    lower.endsWith(".mjs") ||
    lower.endsWith(".cjs")
  ) {
    return "JavaScript";
  }
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "HTML";
  if (lower.endsWith(".css")) return "CSS";
  return "Text";
}

export function App() {
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [backendVersion, setBackendVersion] = useState("0.1.0");
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null);
  const [recent, setRecent] = useState<RecentWorkspace[]>([]);
  const [envs, setEnvs] = useState<PythonEnvInfo[]>([]);
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [splitLayout, setSplitLayout] = useState<"none" | "horizontal" | "vertical">("none");
  const [secondaryPath, setSecondaryPath] = useState<string | null>(null);
  const [focusedPane, setFocusedPane] = useState<"primary" | "secondary">("primary");
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [jumpTarget, setJumpTarget] = useState<EditorJumpTarget | null>(null);
  const [sidebarView, setSidebarView] = useState<SidebarView>("explorer");
  const [searchFocusSignal, setSearchFocusSignal] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<BottomDrawerTab>("run");
  const [terminalRestartSignal, setTerminalRestartSignal] = useState(0);
  const [runSession, setRunSession] = useState<RunSessionInfo | null>(null);
  const [outputChunks, setOutputChunks] = useState<OutputChunk[]>([]);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [docsBookOpen, setDocsBookOpen] = useState(false);
  const [docsBookInitial, setDocsBookInitial] = useState<BuiltinDocId>("pyforge-book");
  const [userSettings, setUserSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResponse | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [updateInstallMessage, setUpdateInstallMessage] = useState<string | null>(null);
  const [crashReports, setCrashReports] = useState<CrashReportsResponse | null>(null);
  const [testCases, setTestCases] = useState<PytestTestCase[]>([]);
  const [lastTestRun, setLastTestRun] = useState<PytestRunResponse | null>(null);
  const [testsDiscovering, setTestsDiscovering] = useState(false);
  const [testsRunning, setTestsRunning] = useState(false);
  const [coverageData, setCoverageData] = useState<PytestCoverageResponse | null>(null);
  const [coverageRunning, setCoverageRunning] = useState(false);
  const [testsAvailable, setTestsAvailable] = useState(true);
  const [testsError, setTestsError] = useState<string | null>(null);
  const [runConfigs, setRunConfigs] = useState<RunConfig[]>([]);
  const [selectedRunConfigId, setSelectedRunConfigId] = useState<string | null>(null);
  const [runConfigModalOpen, setRunConfigModalOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMode, setPaletteMode] = useState<PaletteMode>("files");
  const [fileIndex, setFileIndex] = useState<string[]>([]);
  const [diagnosticsByPath, setDiagnosticsByPath] = useState<Record<string, LintDiagnostic[]>>({});
  const [blameByPath, setBlameByPath] = useState<Record<string, GitBlameLine[]>>({});
  const [breakpointsByPath, setBreakpointsByPath] = useState<Record<string, number[]>>({});
  const [breakpointMetaByPath, setBreakpointMetaByPath] = useState<
    Record<string, Record<number, BreakpointMeta>>
  >({});
  const [debugSession, setDebugSession] = useState<DebugSessionInfo | null>(null);
  const [debugFrames, setDebugFrames] = useState<DebugStackFrame[]>([]);
  const [selectedFrameId, setSelectedFrameId] = useState<number | null>(null);
  const [gitStatus, setGitStatus] = useState<GitStatusResponse | null>(null);
  const [gitBranches, setGitBranches] = useState<GitBranchInfo[]>([]);
  const [gitCommits, setGitCommits] = useState<GitCommitEntry[]>([]);
  const [gitLoading, setGitLoading] = useState(false);
  const [gitAccounts, setGitAccounts] = useState<GitProviderAccount[]>([]);
  const [gitAccountsModalOpen, setGitAccountsModalOpen] = useState(false);
  const [activeDiff, setActiveDiff] = useState<GitDiffResponse | null>(null);
  const [plugins, setPlugins] = useState<PluginInfo[]>([]);
  const [pluginWidgets, setPluginWidgets] = useState<PluginStatusWidget[]>([]);
  const [pluginThemes, setPluginThemes] = useState<PluginTheme[]>([]);
  const [pluginsLoading, setPluginsLoading] = useState(false);
  const [pluginRunningKey, setPluginRunningKey] = useState<string | null>(null);
  const [lastPluginResult, setLastPluginResult] = useState<PluginCommandResponse | null>(null);
  const [scratchpadEntries, setScratchpadEntries] = useState<ScratchpadEntry[]>([]);
  const [scratchpadVars, setScratchpadVars] = useState<ScratchpadVar[]>([]);
  const [scratchpadExecuting, setScratchpadExecuting] = useState(false);
  const [lspStatus, setLspStatus] = useState<LspConnectionStatus>("disconnected");
  const [lspServers, setLspServers] = useState<LspServerStatusInfo[]>([]);
  const [referencesLabel, setReferencesLabel] = useState("");
  const [referencesLocations, setReferencesLocations] = useState<LspReferenceLocation[]>([]);
  const [referencesLoading, setReferencesLoading] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{
    path: string;
    line: number;
    col: number;
    initialName: string;
  } | null>(null);
  const [renameSubmitting, setRenameSubmitting] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(null);

  const fileMenuRef = useRef<HTMLDivElement | null>(null);
  const runWsRef = useRef<WebSocket | null>(null);
  const debugWsRef = useRef<WebSocket | null>(null);
  const lspClientRef = useRef<PythonLspClient | null>(null);
  const lspClientsByLangRef = useRef<Map<string, PythonLspClient>>(new Map());
  const sessionHydratedForRef = useRef<string | null>(null);
  const chunkCounterRef = useRef(0);
  const jumpCounterRef = useRef(0);

  const formatOnSave = userSettings.format_on_save;

  const notify = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const effectiveActivePath =
    splitLayout !== "none" && focusedPane === "secondary" && secondaryPath
      ? secondaryPath
      : activePath;
  const activeTab =
    tabs.find((t) => t.path === effectiveActivePath) ??
    tabs.find((t) => t.path === activePath) ??
    null;
  const primaryTab = tabs.find((t) => t.path === activePath) ?? null;
  const secondaryTab =
    splitLayout !== "none"
      ? (tabs.find((t) => t.path === secondaryPath) ?? primaryTab)
      : null;
  const activeTabDirty = activeTab ? activeTab.content !== activeTab.savedContent : false;
  const activeIsPython = isPythonPath(activePath);
  const activeIsMarkdown = Boolean(activePath && /\.(md|mdx)$/i.test(activePath));
  const activeDiagnostics = activePath ? (diagnosticsByPath[activePath] ?? []) : [];

  const refreshFileIndex = useCallback(async () => {
    try {
      const idx = await pyforgeApi.listWorkspaceFiles();
      setFileIndex(idx.files);
    } catch {
      setFileIndex([]);
    }
  }, []);

  const refreshGit = useCallback(async () => {
    setGitLoading(true);
    try {
      const status = await pyforgeApi.gitStatus();
      setGitStatus(status);
      if (status.is_repo) {
        const [branches, commits] = await Promise.all([
          pyforgeApi.gitBranches(),
          pyforgeApi.gitLog(15),
        ]);
        setGitBranches(branches);
        setGitCommits(commits);
      } else {
        setGitBranches([]);
        setGitCommits([]);
      }
    } catch {
      setGitStatus(null);
      setGitBranches([]);
      setGitCommits([]);
    } finally {
      setGitLoading(false);
    }
  }, []);

  const refreshPlugins = useCallback(async () => {
    setPluginsLoading(true);
    try {
      const list = await pyforgeApi.listPlugins();
      setPlugins(list);
    } catch {
      setPlugins([]);
    } finally {
      setPluginsLoading(false);
    }
  }, []);

  const updateUserSettings = useCallback(
    (next: UserSettings) => {
      setUserSettings(next);
      void pyforgeApi.saveSettings(next).catch(() => {
        notify("Could not save settings", true);
      });
    },
    [notify],
  );

  // Apply live editor font size and Minimal Forge theme class
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--forge-editor-font-size",
      `${userSettings.font_size}px`,
    );
    document.documentElement.classList.toggle(
      "theme-light",
      userSettings.theme === "minimal-forge-light",
    );
  }, [userSettings.font_size, userSettings.theme]);

  const restoreWorkspaceSession = useCallback(async (workspacePath: string) => {
    sessionHydratedForRef.current = null;
    try {
      const sess = await pyforgeApi.getWorkspaceSession();
      setBreakpointsByPath(sess.breakpoints ?? {});
      setSidebarView(sess.sidebar_view ?? "explorer");
      setDrawerOpen(Boolean(sess.drawer_open));
      setDrawerTab(sess.drawer_tab ?? "run");

      if (sess.open_tabs.length > 0) {
        const loaded = await Promise.allSettled(
          sess.open_tabs.map((filePath) => pyforgeApi.readFile(filePath)),
        );
        const restoredTabs: OpenTab[] = [];
        for (const result of loaded) {
          if (result.status === "fulfilled") {
            const file = result.value;
            restoredTabs.push({
              path: file.path,
              name: basename(file.path),
              content: file.content,
              savedContent: file.content,
              mtime: file.mtime,
            });
          }
        }
        setTabs(restoredTabs);
        const preferred =
          sess.active_tab && restoredTabs.some((t) => t.path === sess.active_tab)
            ? sess.active_tab
            : (restoredTabs[0]?.path ?? null);
        setActivePath(preferred);
      } else {
        setTabs([]);
        setActivePath(null);
      }
    } catch {
      // Fall back to empty session if none saved yet
    } finally {
      sessionHydratedForRef.current = workspacePath;
    }
  }, []);

  const refreshMetadata = useCallback(async () => {
    try {
      const [health, current, recentList, envList, pluginList, loadedSettings, lspServersRes] =
        await Promise.all([
          pyforgeApi.health(),
          pyforgeApi.currentWorkspace(),
          pyforgeApi.recentWorkspaces(),
          pyforgeApi.listEnvs(),
          pyforgeApi.listPlugins(),
          pyforgeApi.getSettings().catch(() => DEFAULT_USER_SETTINGS),
          pyforgeApi.getLspServers().catch(() => ({ servers: [] })),
        ]);
      setBackendOnline(true);
      setBackendVersion(health.version);
      setWorkspace(current);
      setRecent(recentList);
      setEnvs(envList);
      setPlugins(pluginList);
      setLspServers(lspServersRes.servers);
      setUserSettings(loadedSettings);
      if (current) {
        void refreshFileIndex();
        void refreshGit();
        void restoreWorkspaceSession(current.path);
      }
    } catch {
      setBackendOnline(false);
    }
  }, [refreshFileIndex, refreshGit, restoreWorkspaceSession]);

  useEffect(() => {
    void (async () => {
      await bootstrapTauriBackend();
      await refreshMetadata();
    })();
  }, [refreshMetadata]);

  const handleCheckUpdates = useCallback(async (force = false) => {
    setCheckingUpdates(true);
    try {
      const res = await pyforgeApi.checkForUpdates(force);
      setUpdateInfo(res);
    } catch {
      // Ignore offline/network errors
    } finally {
      setCheckingUpdates(false);
    }
  }, []);

  const handleInstallUpdate = useCallback(async () => {
    if (installingUpdate) return;
    if (!isTauriRuntime()) {
      if (updateInfo?.release_url) {
        window.open(updateInfo.release_url, "_blank", "noreferrer");
      }
      setUpdateInstallMessage("In-app upgrade is available in the desktop app. Download from GitHub Releases.");
      return;
    }
    setInstallingUpdate(true);
    setUpdateProgress(null);
    setUpdateInstallMessage(null);
    try {
      const res = await installTauriUpdate((pct) => setUpdateProgress(pct));
      if (res.status === "up-to-date") {
        setUpdateInstallMessage("No signed desktop updater package found for this version.");
        notify("Already up to date");
      } else if (res.status === "error") {
        setUpdateInstallMessage(
          `${res.message}. For .deb installs, use View Release or sudo dpkg -i.`,
        );
        notify("Auto-upgrade unavailable for this package; see Settings for details", true);
      }
    } finally {
      setInstallingUpdate(false);
    }
  }, [installingUpdate, notify, updateInfo]);

  const handleRefreshCrashReports = useCallback(async () => {
    try {
      const res = await pyforgeApi.getCrashReports();
      setCrashReports(res);
    } catch {
      // Ignore
    }
  }, []);

  const handleClearCrashReports = useCallback(async () => {
    try {
      const res = await pyforgeApi.clearCrashReports();
      setCrashReports(res);
      notify("Cleared local crash logs");
    } catch {
      // Ignore
    }
  }, [notify]);

  const handleDiscoverTests = useCallback(async () => {
    if (!workspace) return;
    setTestsDiscovering(true);
    setTestsError(null);
    try {
      const res = await pyforgeApi.discoverTests();
      setTestsAvailable(res.available);
      setTestsError(res.error);
      setTestCases(res.tests);
    } catch (err) {
      setTestsError(err instanceof Error ? err.message : "Failed to discover tests");
    } finally {
      setTestsDiscovering(false);
    }
  }, [workspace]);

  const handleRunStructuredTests = useCallback(
    async (nodeIds: string[] = []) => {
      if (!workspace) return;
      setTestsRunning(true);
      setTestsError(null);
      try {
        const res = await pyforgeApi.runStructuredTests(nodeIds);
        setTestsAvailable(res.available);
        setLastTestRun(res);
        setTestCases((prev) => {
          if (prev.length === 0) return res.results;
          const byId = new Map(res.results.map((r) => [r.node_id, r]));
          return prev.map((tc) => byId.get(tc.node_id) ?? tc);
        });
        notify(
          `pytest: ${res.passed} passed, ${res.failed + res.errors} failed, ${res.skipped} skipped`,
          res.failed + res.errors > 0,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to run tests";
        setTestsError(msg);
        notify(msg, true);
      } finally {
        setTestsRunning(false);
      }
    },
    [workspace, notify],
  );

  const handleRunCoverage = useCallback(async () => {
    if (!workspace || coverageRunning) return;
    setCoverageRunning(true);
    try {
      const res = await pyforgeApi.runTestsCoverage();
      if (res.ok) {
        setCoverageData(res);
        notify(`Pytest Coverage: ${res.overall_percent}% across ${res.files.length} file(s)`);
      } else {
        notify(res.error || "Coverage run failed", true);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Coverage run failed", true);
    } finally {
      setCoverageRunning(false);
    }
  }, [workspace, coverageRunning, notify]);

  useEffect(() => {
    if (!backendOnline || !userSettings.auto_check_updates) return;
    void handleCheckUpdates(false);
  }, [backendOnline, userSettings.auto_check_updates, handleCheckUpdates]);

  useEffect(() => {
    if (!backendOnline || !userSettings.crash_reporting_enabled) return;
    const onError = (event: ErrorEvent) => {
      void pyforgeApi
        .reportCrash(event.message || "Uncaught UI error", event.error?.stack ?? "", {
          filename: event.filename || "",
          lineno: String(event.lineno || 0),
        })
        .catch(() => {});
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg = reason instanceof Error ? reason.message : String(reason ?? "Unhandled rejection");
      const stack = reason instanceof Error ? (reason.stack ?? "") : "";
      void pyforgeApi.reportCrash(msg, stack, { type: "unhandledrejection" }).catch(() => {});
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [backendOnline, userSettings.crash_reporting_enabled]);

  useEffect(() => {
    if (!backendOnline) return;
    const ws = new WebSocket(buildWsUrl("/ws/events"));
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as JsonRpcNotification;
        if (
          msg.method === "fs.changed" ||
          msg.method === "workspace.opened" ||
          msg.method === "git.checkout"
        ) {
          setRefreshSignal((n) => n + 1);
          void refreshFileIndex();
          void refreshGit();
        }
      } catch {
        // Ignore malformed messages
      }
    };
    return () => ws.close();
  }, [backendOnline, refreshFileIndex, refreshGit]);

  useEffect(() => {
    return () => {
      runWsRef.current?.close();
      debugWsRef.current?.close();
    };
  }, []);

  // Connect basedpyright Python LSP whenever a workspace is open
  useEffect(() => {
    if (!backendOnline || !workspace?.path) {
      lspClientRef.current?.disconnect();
      lspClientRef.current = null;
      for (const client of lspClientsByLangRef.current.values()) {
        client.disconnect();
      }
      lspClientsByLangRef.current.clear();
      setLspStatus("disconnected");
      return;
    }

    const client = new PythonLspClient((nextStatus) => {
      setLspStatus(nextStatus);
    }, "python");
    lspClientRef.current = client;
    lspClientsByLangRef.current.set("python", client);
    client.connect();

    return () => {
      client.disconnect();
      if (lspClientRef.current === client) {
        lspClientRef.current = null;
      }
      for (const extra of lspClientsByLangRef.current.values()) {
        extra.disconnect();
      }
      lspClientsByLangRef.current.clear();
    };
  }, [backendOnline, workspace?.path]);

  const getLspClientForPath = useCallback(
    (relPath: string): PythonLspClient | null => {
      if (!backendOnline || !workspace?.path) return null;
      if (isPythonPath(relPath)) return lspClientRef.current;

      const lower = relPath.toLowerCase();
      const matched = lspServers.find(
        (srv) =>
          srv.enabled &&
          srv.available &&
          srv.extensions.some((ext) => lower.endsWith(ext.toLowerCase())),
      );
      if (!matched) return null;

      let client = lspClientsByLangRef.current.get(matched.language) ?? null;
      if (!client) {
        client = new PythonLspClient(undefined, matched.language);
        lspClientsByLangRef.current.set(matched.language, client);
        client.connect();
      }
      return client;
    },
    [backendOnline, workspace?.path, lspServers],
  );

  const handleSaveLspServers = useCallback(
    async (nextServers: LspServerConfig[]) => {
      try {
        const res = await pyforgeApi.saveLspServers(nextServers);
        setLspServers(res.servers);
        const enabledLangs = new Set(
          res.servers.filter((s) => s.enabled).map((s) => s.language),
        );
        for (const [lang, client] of lspClientsByLangRef.current.entries()) {
          if (lang !== "python" && !enabledLangs.has(lang)) {
            client.disconnect();
            lspClientsByLangRef.current.delete(lang);
          }
        }
        notify("Saved language server configuration");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to save LSP servers", true);
      }
    },
    [notify],
  );

  // Keep active Python document synced to basedpyright LSP
  useEffect(() => {
    if (!activeTab || !isPythonPath(activeTab.path)) return;
    const targetPath = activeTab.path;
    const targetContent = activeTab.content;
    const timer = window.setTimeout(() => {
      lspClientRef.current?.syncDocument(targetPath, targetContent);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [activeTab?.path, activeTab?.content, lspStatus]);

  // Debounced live Ruff linting for the active Python file
  useEffect(() => {
    if (!workspace || !activeTab || !isPythonPath(activeTab.path)) return;
    const targetPath = activeTab.path;
    const targetContent = activeTab.content;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await pyforgeApi.ruffCheck(targetPath, targetContent);
        if (!cancelled) {
          setDiagnosticsByPath((prev) => ({ ...prev, [targetPath]: res.diagnostics }));
        }
      } catch {
        // Silently ignore transient lint errors
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [workspace, activeTab?.path, activeTab?.content]);

  const handleOpenWorkspace = async (path: string) => {
    try {
      const opened = await pyforgeApi.openWorkspace(path);
      setWorkspace(opened);
      setTabs([]);
      setActivePath(null);
      setDiagnosticsByPath({});
      setRefreshSignal((n) => n + 1);
      const [recentList, envList] = await Promise.all([
        pyforgeApi.recentWorkspaces(),
        pyforgeApi.listEnvs(),
      ]);
      setRecent(recentList);
      setEnvs(envList);
      setActiveDiff(null);
      setScratchpadEntries([]);
      setScratchpadVars([]);
      void refreshFileIndex();
      void refreshGit();
      void refreshPlugins();
      void restoreWorkspaceSession(opened.path);
      notify(`Opened workspace '${opened.name}'`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not open workspace", true);
      throw err;
    }
  };

  const handleOpenFile = useCallback(
    async (path: string, targetLine?: number, targetCol = 1) => {
      setActiveDiff(null);
      const existing = tabs.find((t) => t.path === path);
      const openIntoSecondary = splitLayout !== "none" && focusedPane === "secondary";
      if (existing) {
        if (openIntoSecondary) {
          setSecondaryPath(path);
        } else {
          setActivePath(path);
        }
      } else {
        try {
          const file = await pyforgeApi.readFile(path);
          setTabs((prev) => [
            ...prev,
            {
              path: file.path,
              name: basename(file.path),
              content: file.content,
              savedContent: file.content,
              mtime: file.mtime,
            },
          ]);
          if (openIntoSecondary) {
            setSecondaryPath(file.path);
          } else {
            setActivePath(file.path);
          }
          void pyforgeApi.dispatchPluginEvent("file_open", file.path, file.content).catch(() => {});
        } catch (err) {
          notify(err instanceof Error ? err.message : "Could not read file", true);
          return;
        }
      }

      if (targetLine !== undefined) {
        jumpCounterRef.current += 1;
        setJumpTarget({ line: targetLine, col: targetCol, seq: jumpCounterRef.current });
      }
    },
    [tabs, splitLayout, focusedPane, notify],
  );

  const handleCloseTab = (path: string) => {
    const target = tabs.find((t) => t.path === path);
    if (
      target &&
      target.content !== target.savedContent &&
      !window.confirm(`Close '${target.name}' with unsaved changes?`)
    ) {
      return;
    }
    setTabs((prev) => {
      const next = prev.filter((t) => t.path !== path);
      if (activePath === path) {
        setActivePath(next.length > 0 ? next[next.length - 1].path : null);
      }
      if (secondaryPath === path) {
        setSecondaryPath(next.length > 0 ? next[next.length - 1].path : null);
      }
      if (next.length === 0) {
        setSplitLayout("none");
        setFocusedPane("primary");
      }
      return next;
    });
    setDiagnosticsByPath((prev) => {
      if (!(path in prev)) return prev;
      const next = { ...prev };
      delete next[path];
      return next;
    });
    setBlameByPath((prev) => {
      if (!(path in prev)) return prev;
      const next = { ...prev };
      delete next[path];
      return next;
    });
    getLspClientForPath(path)?.closeDocument(path);
  };

  const handleNavigateDefinition = useCallback(
    (target: LspDefinitionTarget) => {
      if (target.path) {
        void handleOpenFile(target.path, target.line, target.col);
      } else {
        const tail = target.externalUri.split("/").pop() ?? target.externalUri;
        notify(`Defined externally: ${tail}:${target.line}`);
      }
    },
    [handleOpenFile, notify],
  );

  const handleGoToDefinitionCommand = useCallback(async () => {
    if (!activeTab || !isPythonPath(activeTab.path) || !lspClientRef.current?.isReady()) {
      return;
    }
    lspClientRef.current.syncDocument(activeTab.path, activeTab.content);
    try {
      const target = await lspClientRef.current.definition(
        activeTab.path,
        cursor.line - 1,
        cursor.col - 1,
      );
      if (target) {
        handleNavigateDefinition(target);
      } else {
        notify("No definition found at cursor");
      }
    } catch {
      notify("Could not resolve definition", true);
    }
  }, [activeTab, cursor.line, cursor.col, handleNavigateDefinition, notify]);

  const handleFindReferences = useCallback(
    async (line = cursor.line, col = cursor.col) => {
      if (!activeTab || !isPythonPath(activeTab.path) || !lspClientRef.current?.isReady()) {
        return;
      }
      lspClientRef.current.syncDocument(activeTab.path, activeTab.content);
      setReferencesLabel(`${activeTab.name}:${line}:${col}`);
      setReferencesLoading(true);
      setDrawerTab("references");
      setDrawerOpen(true);
      try {
        const locs = await lspClientRef.current.references(
          activeTab.path,
          line - 1,
          col - 1,
          true,
        );
        setReferencesLocations(locs);
      } catch {
        setReferencesLocations([]);
        notify("Could not find references", true);
      } finally {
        setReferencesLoading(false);
      }
    },
    [activeTab, cursor.line, cursor.col, notify],
  );

  const handleOpenRenameSymbol = useCallback(
    async (line = cursor.line, col = cursor.col, symbolHint = "") => {
      if (!activeTab || !isPythonPath(activeTab.path) || !lspClientRef.current?.isReady()) {
        return;
      }
      lspClientRef.current.syncDocument(activeTab.path, activeTab.content);
      try {
        const prep = await lspClientRef.current.prepareRename(
          activeTab.path,
          line - 1,
          col - 1,
        );
        if (!prep) {
          notify("Cannot rename symbol at cursor");
          return;
        }
        const fallbackLine = activeTab.content.split("\n")[line - 1] ?? "";
        const before = fallbackLine.slice(0, Math.max(0, col - 1)).match(/[A-Za-z0-9_]*$/)?.[0] ?? "";
        const after = fallbackLine.slice(Math.max(0, col - 1)).match(/^[A-Za-z0-9_]*/)?.[0] ?? "";
        const inferredWord = symbolHint || `${before}${after}`;
        setRenameTarget({
          path: activeTab.path,
          line,
          col,
          initialName: prep.placeholder || inferredWord,
        });
      } catch (err) {
        notify(err instanceof Error ? err.message : "Cannot rename symbol at cursor", true);
      }
    },
    [activeTab, cursor.line, cursor.col, notify],
  );

  const handleExecuteRename = useCallback(
    async (newName: string) => {
      if (!renameTarget || !lspClientRef.current?.isReady()) return;
      setRenameSubmitting(true);
      try {
        const groups = await lspClientRef.current.rename(
          renameTarget.path,
          renameTarget.line - 1,
          renameTarget.col - 1,
          newName,
        );
        const workspaceGroups = groups.filter((g) => g.path !== null && g.edits.length > 0);
        if (workspaceGroups.length === 0) {
          notify("No rename edits returned");
          setRenameTarget(null);
          return;
        }

        const openPaths = new Set(tabs.map((t) => t.path));
        const openEditsByPath = new Map<string, typeof workspaceGroups[number]["edits"]>();
        const diskEdits: typeof workspaceGroups = [];

        for (const group of workspaceGroups) {
          if (!group.path) continue;
          if (openPaths.has(group.path)) {
            openEditsByPath.set(group.path, group.edits);
          } else {
            diskEdits.push(group);
          }
        }

        if (openEditsByPath.size > 0) {
          setTabs((prev) =>
            prev.map((tab) => {
              const edits = openEditsByPath.get(tab.path);
              if (!edits) return tab;
              const nextContent = applyLspTextEdits(tab.content, edits);
              lspClientRef.current?.syncDocument(tab.path, nextContent);
              return { ...tab, content: nextContent };
            }),
          );
        }

        for (const group of diskEdits) {
          if (!group.path) continue;
          const file = await pyforgeApi.readFile(group.path);
          const nextContent = applyLspTextEdits(file.content, group.edits);
          await pyforgeApi.writeFile(group.path, nextContent, file.mtime);
        }

        notify(
          `Renamed to "${newName}" across ${workspaceGroups.length} ${
            workspaceGroups.length === 1 ? "file" : "files"
          }`,
        );
        setRenameTarget(null);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Rename failed", true);
      } finally {
        setRenameSubmitting(false);
      }
    },
    [renameTarget, tabs, notify],
  );

  const handleContentChangeForPath = useCallback((targetPath: string, nextContent: string) => {
    setTabs((prev) =>
      prev.map((tab) => (tab.path === targetPath ? { ...tab, content: nextContent } : tab)),
    );
  }, []);

  const handleToggleSplit = useCallback(
    (mode: "horizontal" | "vertical") => {
      if (splitLayout === mode) {
        setSplitLayout("none");
        setFocusedPane("primary");
        return;
      }
      setSplitLayout(mode);
      if (!secondaryPath && activePath) {
        setSecondaryPath(activePath);
      }
    },
    [splitLayout, secondaryPath, activePath],
  );

  const handleCloseSplit = useCallback(() => {
    setSplitLayout("none");
    setFocusedPane("primary");
  }, []);

  const [fixingRuff, setFixingRuff] = useState(false);
  const [spellCheckEnabled, setSpellCheckEnabled] = useState(true);
  const [markdownPreviewOpen, setMarkdownPreviewOpen] = useState(false);
  const [goToLineOpen, setGoToLineOpen] = useState(false);
  const [goToLineInput, setGoToLineInput] = useState("1");
  const [aiExplainOpen, setAiExplainOpen] = useState(false);
  const [aiErrorText, setAiErrorText] = useState("");

  const handleFormatActive = useCallback(async () => {
    if (!activeTab || !isPythonPath(activeTab.path)) return;
    try {
      const res = await pyforgeApi.ruffFormat(activeTab.path, activeTab.content);
      if (res.changed) {
        setTabs((prev) =>
          prev.map((tab) =>
            tab.path === activeTab.path ? { ...tab, content: res.content } : tab,
          ),
        );
        notify(`Formatted ${activeTab.name} with Ruff`);
      } else {
        notify(`${activeTab.name} is already formatted`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ruff format failed", true);
    }
  }, [activeTab, notify]);

  const handleFixActive = useCallback(
    async (explicitPath?: string) => {
      const targetTab = explicitPath
        ? (tabs.find((t) => t.path === explicitPath) ?? null)
        : activeTab;
      if (!targetTab || !isPythonPath(targetTab.path) || fixingRuff) return;
      setFixingRuff(true);
      try {
        const res = await pyforgeApi.ruffFix(targetTab.path, targetTab.content);
        if (!res.available) {
          notify("Ruff is not available in the backend environment", true);
          return;
        }
        setDiagnosticsByPath((prev) => ({ ...prev, [targetTab.path]: res.diagnostics }));
        if (res.changed) {
          setTabs((prev) =>
            prev.map((tab) =>
              tab.path === targetTab.path ? { ...tab, content: res.content } : tab,
            ),
          );
          const remaining = res.diagnostics.length;
          notify(
            remaining === 0
              ? `Fixed ${targetTab.name} with Ruff`
              : `Applied Ruff fixes to ${targetTab.name} (${remaining} remaining)`,
          );
        } else {
          notify(`No auto-fixable Ruff issues in ${targetTab.name}`);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Ruff auto-fix failed", true);
      } finally {
        setFixingRuff(false);
      }
    },
    [tabs, activeTab, fixingRuff, notify],
  );

  const handleSave = useCallback(
    async (explicitPath?: string, options?: { skipFormat?: boolean }): Promise<boolean> => {
      const targetTab = explicitPath
        ? (tabs.find((t) => t.path === explicitPath) ?? null)
        : activeTab;
      if (!targetTab) return false;
      try {
        let contentToSave = targetTab.content;
        let formatted = false;

        if (formatOnSave && !options?.skipFormat && isPythonPath(targetTab.path)) {
          try {
            const fmt = await pyforgeApi.ruffFormat(targetTab.path, contentToSave);
            if (fmt.available && fmt.changed) {
              contentToSave = fmt.content;
              formatted = true;
            }
          } catch {
            // Keep saving even if formatting fails
          }
        }

        const saved = await pyforgeApi.writeFile(targetTab.path, contentToSave, targetTab.mtime);
        setTabs((prev) =>
          prev.map((tab) =>
            tab.path === targetTab.path
              ? {
                  ...tab,
                  content: contentToSave,
                  savedContent: contentToSave,
                  mtime: saved.mtime,
                }
              : tab,
          ),
        );
        notify(formatted ? `Formatted & saved ${targetTab.name}` : `Saved ${targetTab.name}`);
        void refreshGit();
        void pyforgeApi
          .dispatchPluginEvent("file_save", targetTab.path, contentToSave)
          .then((res) => {
            if (res.messages.length > 0) {
              notify(res.messages[0]);
            }
          })
          .catch(() => {});
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to save file", true);
        return false;
      }
    },
    [tabs, activeTab, formatOnSave, notify, refreshGit],
  );

  // Auto-Save dirty active tab when enabled in Settings
  useEffect(() => {
    if (!userSettings.auto_save || !activeTab || !activeTabDirty) return;
    const timer = window.setTimeout(() => {
      void handleSave(undefined, { skipFormat: true });
    }, userSettings.auto_save_delay_ms);
    return () => window.clearTimeout(timer);
  }, [
    userSettings.auto_save,
    userSettings.auto_save_delay_ms,
    activeTab?.path,
    activeTab?.content,
    activeTabDirty,
    handleSave,
  ]);

  useEffect(() => {
    if (!fileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFileMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [fileMenuOpen]);

  const handleMenuCreate = async (kind: "create_file" | "create_dir") => {
    setFileMenuOpen(false);
    if (!workspace) return;
    const label = kind === "create_file" ? "New file path (e.g. src/app.py)" : "New folder path";
    const entered = window.prompt(label);
    if (!entered || !entered.trim()) return;
    try {
      const res = await pyforgeApi.fileOp(kind, entered.trim());
      setRefreshSignal((n) => n + 1);
      if (kind === "create_file") {
        await handleOpenFile(res.path);
      }
      notify(kind === "create_file" ? `Created ${res.path}` : `Created folder ${res.path}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Operation failed", true);
    }
  };

  const handleMenuSaveAll = async () => {
    setFileMenuOpen(false);
    const dirtyTabs = tabs.filter((t) => t.content !== t.savedContent);
    for (const tab of dirtyTabs) {
      await handleSave(tab.path);
    }
  };

  const handleMenuDeleteActive = async () => {
    setFileMenuOpen(false);
    if (!activeTab) return;
    if (!window.confirm(`Delete '${activeTab.path}'?`)) return;
    const targetPath = activeTab.path;
    try {
      await pyforgeApi.fileOp("delete", targetPath);
      setTabs((prev) => {
        const next = prev.filter((t) => t.path !== targetPath);
        if (activePath === targetPath) {
          setActivePath(next.length > 0 ? next[next.length - 1].path : null);
        }
        if (secondaryPath === targetPath) {
          setSecondaryPath(next.length > 0 ? next[next.length - 1].path : null);
        }
        if (next.length === 0) {
          setSplitLayout("none");
          setFocusedPane("primary");
        }
        return next;
      });
      setRefreshSignal((n) => n + 1);
      notify(`Deleted ${targetPath}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", true);
    }
  };

  // Debounced persistence of per-workspace session state (tabs, breakpoints, layout)
  useEffect(() => {
    if (!workspace?.path || sessionHydratedForRef.current !== workspace.path) return;
    const openTabs = tabs.map((t) => t.path);
    const timer = window.setTimeout(() => {
      void pyforgeApi
        .saveWorkspaceSession({
          open_tabs: openTabs,
          active_tab: activePath,
          breakpoints: breakpointsByPath,
          sidebar_view: sidebarView,
          drawer_open: drawerOpen,
          drawer_tab: drawerTab === "references" ? "run" : drawerTab,
        })
        .catch(() => {});
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    workspace?.path,
    tabs,
    activePath,
    breakpointsByPath,
    sidebarView,
    drawerOpen,
    drawerTab,
  ]);

  const handleSelectEnv = async (executable: string) => {
    try {
      const selected = await pyforgeApi.selectEnv(executable);
      const updated = await pyforgeApi.listEnvs();
      setEnvs(updated);
      notify(`Active Python: ${selected.version} (${selected.name})`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to switch interpreter", true);
    }
  };

  const MAX_RUN_CHUNKS = 2000;

  const appendChunk = (stream: OutputChunk["stream"], text: string) => {
    chunkCounterRef.current += 1;
    const id = chunkCounterRef.current;
    setOutputChunks((prev) => {
      const next = [...prev, { id, stream, text }];
      return next.length > MAX_RUN_CHUNKS ? next.slice(next.length - MAX_RUN_CHUNKS) : next;
    });
  };

  useEffect(() => {
    if (!backendOnline || !workspace?.path || !gitStatus?.is_repo || !activePath) return;
    let cancelled = false;
    void pyforgeApi
      .gitBlame(activePath)
      .then((res) => {
        if (!cancelled) {
          setBlameByPath((prev) => ({ ...prev, [activePath]: res.lines }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [backendOnline, workspace?.path, gitStatus?.is_repo, activePath, refreshSignal]);

  useEffect(() => {
    if (!backendOnline || !workspace?.path) {
      setRunConfigs([]);
      setSelectedRunConfigId(null);
      return;
    }
    void pyforgeApi
      .listRunConfigs()
      .then((res) => setRunConfigs(res.configs))
      .catch(() => {});
  }, [backendOnline, workspace?.path]);

  const handleSaveRunConfig = useCallback(
    async (payload: RunConfigUpsertRequest): Promise<RunConfig | null> => {
      try {
        const saved = await pyforgeApi.saveRunConfig(payload);
        setRunConfigs((prev) => {
          const exists = prev.some((c) => c.id === saved.id);
          return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved];
        });
        notify(`Saved run configuration '${saved.name}'`);
        return saved;
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to save run configuration", true);
        return null;
      }
    },
    [notify],
  );

  const handleDeleteRunConfig = useCallback(
    async (configId: string) => {
      try {
        await pyforgeApi.deleteRunConfig(configId);
        setRunConfigs((prev) => prev.filter((c) => c.id !== configId));
        if (selectedRunConfigId === configId) {
          setSelectedRunConfigId(null);
        }
        notify("Deleted run configuration");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to delete run configuration", true);
      }
    },
    [selectedRunConfigId, notify],
  );

  const handleRun = useCallback(
    async (
      mode: RunMode,
      target: string,
      args: string[] = [],
      cwd?: string | null,
      envFile?: string | null,
    ) => {
      if (!workspace) {
        notify("Open a workspace first", true);
        return;
      }
      if (activeTab && activeTab.path === target && activeTab.content !== activeTab.savedContent) {
        const ok = await handleSave();
        if (!ok) return;
      }

      runWsRef.current?.close();
      setDrawerTab("run");
      setDrawerOpen(true);
      setOutputChunks([]);

      try {
        const session = await pyforgeApi.startRun(mode, target, args, cwd, envFile);
        setRunSession(session);
        appendChunk("system", `$ ${session.command.join(" ")}\n`);

        const ws = new WebSocket(buildWsUrl(`/ws/run/${session.run_id}`));
        runWsRef.current = ws;
        ws.onmessage = (event) => {
          const payload = JSON.parse(event.data as string) as RunStreamEvent;
          if (payload.type === "output") {
            appendChunk(payload.stream, payload.data);
          } else if (payload.type === "exit") {
            setRunSession((prev) =>
              prev
                ? {
                    ...prev,
                    status: payload.status as RunSessionInfo["status"],
                    exit_code: payload.exit_code,
                  }
                : prev,
            );
            appendChunk("system", `\n[Process ${payload.status} with code ${payload.exit_code}]\n`);
          } else if (payload.type === "error") {
            setRunSession((prev) => (prev ? { ...prev, status: "error" } : prev));
            appendChunk("stderr", `\n[Error: ${payload.message}]\n`);
          }
        };
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to start run", true);
      }
    },
    [workspace, activeTab, handleSave, notify],
  );

  const handleStopRun = async () => {
    if (!runSession) return;
    try {
      const stopped = await pyforgeApi.stopRun(runSession.run_id);
      setRunSession(stopped);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not stop run", true);
    }
  };

  const buildBreakpointSpecsForPath = useCallback(
    (
      path: string,
      lines: number[],
      metaByPath: Record<string, Record<number, BreakpointMeta>> = breakpointMetaByPath,
    ) =>
      lines.map((line) => {
        const meta = metaByPath[path]?.[line];
        return {
          line,
          condition: meta?.condition ?? null,
          log_message: meta?.logMessage ?? null,
        };
      }),
    [breakpointMetaByPath],
  );

  const handleToggleBreakpoint = useCallback(
    (path: string, line: number) => {
      setBreakpointsByPath((prev) => {
        const existing = prev[path] ?? [];
        const hasLine = existing.includes(line);
        const nextLines = hasLine
          ? existing.filter((l) => l !== line)
          : [...existing, line].sort((a, b) => a - b);

        if (
          debugSession &&
          (debugSession.status === "running" || debugSession.status === "paused")
        ) {
          const specs = buildBreakpointSpecsForPath(path, nextLines);
          void pyforgeApi
            .syncBreakpoints(debugSession.session_id, path, nextLines, specs)
            .catch(() => {});
        }

        if (nextLines.length === 0) {
          const rest = { ...prev };
          delete rest[path];
          return rest;
        }
        return { ...prev, [path]: nextLines };
      });
    },
    [debugSession, buildBreakpointSpecsForPath],
  );

  const handleUpdateBreakpointMeta = useCallback(
    (path: string, line: number, meta: BreakpointMeta) => {
      setBreakpointMetaByPath((prev) => {
        const nextForPath = { ...(prev[path] ?? {}) };
        if (!meta.condition && !meta.logMessage) {
          delete nextForPath[line];
        } else {
          nextForPath[line] = meta;
        }
        const nextAll = { ...prev, [path]: nextForPath };
        if (
          debugSession &&
          (debugSession.status === "running" || debugSession.status === "paused")
        ) {
          const lines = breakpointsByPath[path] ?? [];
          const specs = buildBreakpointSpecsForPath(path, lines, nextAll);
          void pyforgeApi
            .syncBreakpoints(debugSession.session_id, path, lines, specs)
            .catch(() => {});
        }
        return nextAll;
      });
    },
    [debugSession, breakpointsByPath, buildBreakpointSpecsForPath],
  );

  const handleStartDebug = useCallback(
    async (explicitTarget?: string) => {
      const targetPath =
        explicitTarget ?? (activeTab && isPythonPath(activeTab.path) ? activeTab.path : null);
      if (!workspace || !targetPath) {
        notify("Open a Python file to start debugging", true);
        return;
      }
      const targetTab = tabs.find((t) => t.path === targetPath);
      if (targetTab && targetTab.content !== targetTab.savedContent) {
        const ok = await handleSave(targetTab.path);
        if (!ok) return;
      }

      debugWsRef.current?.close();
      setSidebarView("debug");
      setDrawerTab("run");
      setDrawerOpen(true);
      setOutputChunks([]);
      setDebugFrames([]);
      setSelectedFrameId(null);

      try {
        const hasAnyBp = Object.values(breakpointsByPath).some((lines) => lines.length > 0);
        const breakpointSpecs = Object.fromEntries(
          Object.entries(breakpointsByPath)
            .filter(([, lines]) => lines.length > 0)
            .map(([bpPath, lines]) => [bpPath, buildBreakpointSpecsForPath(bpPath, lines)]),
        );
        const started = await pyforgeApi.startDebug(
          targetPath,
          breakpointsByPath,
          !hasAnyBp,
          breakpointSpecs,
        );
      setDebugSession(started);
      appendChunk(
        "system",
        `[Debug] Started ${started.target} (${hasAnyBp ? "breakpoints active" : "stop on entry"})\n`,
      );

      const ws = new WebSocket(buildWsUrl(`/ws/debug/${started.session_id}`));
      debugWsRef.current = ws;
      ws.onmessage = (event) => {
        const payload = JSON.parse(event.data as string) as DebugStreamEvent;
        if (payload.type === "stopped") {
          setDebugSession((prev) =>
            prev
              ? {
                  ...prev,
                  status: "paused",
                  thread_id: payload.thread_id,
                  top_frame: payload.top_frame,
                }
              : prev,
          );
          setDebugFrames(payload.frames);
          const top = payload.top_frame;
          if (top) {
            setSelectedFrameId(top.id);
            if (top.path) {
              void handleOpenFile(top.path, top.line, top.col);
            }
          }
        } else if (payload.type === "continued") {
          setDebugSession((prev) =>
            prev ? { ...prev, status: "running", top_frame: null } : prev,
          );
          setDebugFrames([]);
          setSelectedFrameId(null);
        } else if (payload.type === "output") {
          appendChunk(payload.stream, payload.data);
        } else if (payload.type === "terminated") {
          setDebugSession((prev) =>
            prev
              ? {
                  ...prev,
                  status: "terminated",
                  exit_code: payload.exit_code,
                  top_frame: null,
                }
              : prev,
          );
          setDebugFrames([]);
          setSelectedFrameId(null);
          appendChunk(
            "system",
            `\n[Debug session terminated${payload.exit_code !== null ? ` with code ${payload.exit_code}` : ""}]\n`,
          );
        } else if (payload.type === "error") {
          setDebugSession((prev) => (prev ? { ...prev, status: "error" } : prev));
          appendChunk("stderr", `\n[Debug error: ${payload.message}]\n`);
        }
      };
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to start debugger", true);
    }
  }, [
    workspace,
    activeTab,
    tabs,
    breakpointsByPath,
    buildBreakpointSpecsForPath,
    handleSave,
    handleOpenFile,
    notify,
  ]);

  const handleDebugAction = useCallback(
    async (action: DebugActionKind) => {
      if (!debugSession) return;
      try {
        const updated = await pyforgeApi.debugAction(debugSession.session_id, action);
        setDebugSession(updated);
        if (action === "stop" || action === "continue") {
          setDebugFrames([]);
          setSelectedFrameId(null);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : `Debug '${action}' failed`, true);
      }
    },
    [debugSession, notify],
  );

  const handleRestartDebug = useCallback(async () => {
    const target = debugSession?.target;
    if (
      debugSession &&
      (debugSession.status === "running" || debugSession.status === "paused")
    ) {
      await handleDebugAction("stop");
    }
    await handleStartDebug(target);
  }, [debugSession, handleDebugAction, handleStartDebug]);

  const handleSelectDebugFrame = useCallback(
    (frame: DebugStackFrame) => {
      setSelectedFrameId(frame.id);
      if (frame.path) {
        void handleOpenFile(frame.path, frame.line, frame.col);
      }
    },
    [handleOpenFile],
  );

  const handleOpenGitDiff = useCallback(
    async (path: string, staged: boolean) => {
      try {
        const diff = await pyforgeApi.gitDiff(path, staged);
        setActiveDiff(diff);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not load diff", true);
      }
    },
    [notify],
  );

  const handleGitStage = useCallback(
    async (paths: string[]) => {
      try {
        const updated = await pyforgeApi.gitStage(paths);
        setGitStatus(updated);
        if (activeDiff && (paths.length === 0 || paths.includes(activeDiff.path))) {
          const refreshed = await pyforgeApi.gitDiff(activeDiff.path, true);
          setActiveDiff(refreshed.diff ? refreshed : null);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Git stage failed", true);
      }
    },
    [activeDiff, notify],
  );

  const handleGitUnstage = useCallback(
    async (paths: string[]) => {
      try {
        const updated = await pyforgeApi.gitUnstage(paths);
        setGitStatus(updated);
        if (activeDiff && (paths.length === 0 || paths.includes(activeDiff.path))) {
          const refreshed = await pyforgeApi.gitDiff(activeDiff.path, false);
          setActiveDiff(refreshed.diff ? refreshed : null);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Git unstage failed", true);
      }
    },
    [activeDiff, notify],
  );

  const refreshGitAccounts = useCallback(async () => {
    try {
      const res = await pyforgeApi.gitAccounts();
      setGitAccounts(res.accounts);
    } catch {
      // ignore if offline
    }
  }, []);

  useEffect(() => {
    if (backendOnline) {
      void refreshGitAccounts();
    }
  }, [backendOnline, refreshGitAccounts]);

  const handleGitCommit = useCallback(
    async (message: string, autoPush = false): Promise<boolean> => {
      try {
        const res = await pyforgeApi.gitCommit(message);
        setActiveDiff(null);
        if (autoPush) {
          try {
            const pushRes = await pyforgeApi.gitPush();
            setGitStatus(pushRes.status);
            await refreshGit();
            notify(`Committed ${res.short_sha} & pushed: ${pushRes.output}`);
          } catch (pushErr) {
            await refreshGit();
            notify(
              `Committed ${res.short_sha}, but push failed: ${pushErr instanceof Error ? pushErr.message : "unknown error"}`,
              true,
            );
          }
        } else {
          await refreshGit();
          notify(`Committed ${res.short_sha}: ${res.message.split("\n")[0]}`);
        }
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : "Git commit failed", true);
        return false;
      }
    },
    [refreshGit, notify],
  );

  const handleGitPull = useCallback(async () => {
    try {
      const res = await pyforgeApi.gitPull();
      setGitStatus(res.status);
      setActiveDiff(null);
      setRefreshSignal((n) => n + 1);
      await refreshGit();
      notify(`Git pull: ${res.output}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Git pull failed", true);
    }
  }, [refreshGit, notify]);

  const handleGitPush = useCallback(async () => {
    try {
      const res = await pyforgeApi.gitPush();
      setGitStatus(res.status);
      await refreshGit();
      notify(`Git push: ${res.output}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Git push failed", true);
    }
  }, [refreshGit, notify]);

  const handleGitStageHunk = useCallback(
    async (patch: string, reverse: boolean) => {
      try {
        const updated = await pyforgeApi.gitStageHunk(patch, reverse);
        setGitStatus(updated);
        if (activeDiff) {
          try {
            const refreshed = await pyforgeApi.gitDiff(activeDiff.path, activeDiff.staged);
            setActiveDiff(refreshed.diff.trim() ? refreshed : null);
          } catch {
            setActiveDiff(null);
          }
        }
        notify(reverse ? "Unstaged hunk" : "Staged hunk");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Hunk staging failed", true);
      }
    },
    [activeDiff, notify],
  );

  const handleGitCheckout = useCallback(
    async (branch: string, create = false) => {
      try {
        const updated = await pyforgeApi.gitCheckout(branch, create);
        setGitStatus(updated);
        setActiveDiff(null);
        setRefreshSignal((n) => n + 1);
        await refreshGit();
        notify(`Switched to branch '${updated.branch ?? branch}'`);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Branch switch failed", true);
      }
    },
    [refreshGit, notify],
  );

  const handleScratchpadExec = useCallback(
    async (code: string, label = "Scratchpad") => {
      if (!workspace) {
        notify("Open a workspace first", true);
        return;
      }
      setDrawerTab("scratchpad");
      setDrawerOpen(true);
      setScratchpadExecuting(true);
      try {
        const res = await pyforgeApi.scratchpadExec(code, label);
        setScratchpadVars(res.variables);
        setScratchpadEntries((prev) => [
          ...prev,
          { id: Date.now() + Math.random(), label, code, response: res },
        ]);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Scratchpad execution failed", true);
      } finally {
        setScratchpadExecuting(false);
      }
    },
    [workspace, notify],
  );

  const handleScratchpadReset = useCallback(async () => {
    try {
      await pyforgeApi.scratchpadReset();
      setScratchpadVars([]);
      notify("Scratchpad Python kernel reset");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not reset kernel", true);
    }
  }, [notify]);

  useEffect(() => {
    if (!backendOnline || !workspace?.path) {
      setPluginWidgets([]);
      setPluginThemes([]);
      return;
    }
    void pyforgeApi
      .listPluginWidgets(activePath)
      .then((res) => setPluginWidgets(res))
      .catch(() => {});
    void pyforgeApi
      .listPluginThemes()
      .then((res) => setPluginThemes(res))
      .catch(() => {});
  }, [backendOnline, workspace?.path, activePath, plugins]);

  const handleInstallPlugin = useCallback(
    async (source: string): Promise<boolean> => {
      try {
        const installed = await pyforgeApi.installPlugin(source);
        const all = await pyforgeApi.listPlugins();
        setPlugins(all);
        notify(`Installed plugin '${installed.name}'`);
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to install plugin", true);
        return false;
      }
    },
    [notify],
  );

  const handleUninstallPlugin = useCallback(
    async (pluginId: string) => {
      try {
        await pyforgeApi.uninstallPlugin(pluginId);
        const all = await pyforgeApi.listPlugins();
        setPlugins(all);
        notify(`Uninstalled plugin '${pluginId}'`);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to uninstall plugin", true);
      }
    },
    [notify],
  );

  const handleReloadPlugins = useCallback(async () => {
    setPluginsLoading(true);
    try {
      const reloaded = await pyforgeApi.reloadPlugins();
      setPlugins(reloaded);
      notify(`Reloaded ${reloaded.length} plugin(s)`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to reload plugins", true);
    } finally {
      setPluginsLoading(false);
    }
  }, [notify]);

  const handleTogglePlugin = useCallback(
    async (pluginId: string, enabled: boolean) => {
      try {
        const updated = await pyforgeApi.togglePlugin(pluginId, enabled);
        setPlugins((prev) => prev.map((p) => (p.id === pluginId ? updated : p)));
        notify(`${updated.name} ${enabled ? "enabled" : "disabled"}`);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not toggle plugin", true);
      }
    },
    [notify],
  );

  const handleRunPluginCommand = useCallback(
    async (pluginId: string, commandId: string) => {
      if (!workspace) {
        notify("Open a workspace first", true);
        return;
      }
      const key = `${pluginId}:${commandId}`;
      setPluginRunningKey(key);
      setSidebarView("plugins");
      try {
        const res = await pyforgeApi.runPluginCommand(
          pluginId,
          commandId,
          activeTab?.path ?? null,
          activeTab?.content ?? null,
        );
        setLastPluginResult(res);
        notify(res.summary);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Plugin command failed", true);
      } finally {
        setPluginRunningKey(null);
      }
    },
    [workspace, activeTab, notify],
  );

  const openPalette = useCallback(
    (mode: PaletteMode) => {
      if (workspace) {
        void refreshFileIndex();
      }
      setPaletteMode(mode);
      setPaletteOpen(true);
    },
    [workspace, refreshFileIndex],
  );

  // Global keyboard shortcuts (Ctrl+P, Ctrl+Shift+P, Ctrl+Shift+F, Ctrl+`, F5/F10/F11)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F5") {
        event.preventDefault();
        if (event.shiftKey && (event.ctrlKey || event.metaKey)) {
          if (debugSession) {
            void handleRestartDebug();
          }
        } else if (event.shiftKey) {
          if (debugSession && (debugSession.status === "running" || debugSession.status === "paused")) {
            void handleDebugAction("stop");
          }
        } else if (debugSession?.status === "paused") {
          void handleDebugAction("continue");
        } else if (!debugSession || debugSession.status === "terminated" || debugSession.status === "error") {
          void handleStartDebug();
        }
        return;
      }
      if (event.key === "F10" && debugSession?.status === "paused") {
        event.preventDefault();
        void handleDebugAction("next");
        return;
      }
      if (event.key === "F11" && debugSession?.status === "paused") {
        event.preventDefault();
        void handleDebugAction(event.shiftKey ? "stepOut" : "stepIn");
        return;
      }

      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const key = event.key.toLowerCase();

      if (key === "p" && event.shiftKey) {
        event.preventDefault();
        openPalette("commands");
      } else if (key === "p" && !event.shiftKey) {
        event.preventDefault();
        openPalette("files");
      } else if (key === "f" && event.shiftKey) {
        event.preventDefault();
        setSidebarView("search");
        setSearchFocusSignal((n) => n + 1);
      } else if (key === "g" && event.shiftKey) {
        event.preventDefault();
        setSidebarView("git");
        void refreshGit();
      } else if (key === "v" && event.shiftKey) {
        event.preventDefault();
        setMarkdownPreviewOpen((v) => !v);
      } else if (key === "g" && !event.shiftKey) {
        event.preventDefault();
        if (activeTab) {
          setGoToLineInput(String(cursor.line));
          setGoToLineOpen(true);
        }
      } else if (event.key === "," && !event.shiftKey) {
        event.preventDefault();
        setSettingsModalOpen((v) => !v);
      } else if (event.key === "`" && !event.shiftKey) {
        event.preventDefault();
        setDrawerOpen((open) => {
          if (open && drawerTab === "terminal") return false;
          setDrawerTab("terminal");
          return true;
        });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    openPalette,
    drawerTab,
    debugSession,
    handleDebugAction,
    handleRestartDebug,
    handleStartDebug,
    refreshGit,
  ]);

  const forgeCommands = useMemo<ForgeCommand[]>(
    () => [
      {
        id: "lsp.definition",
        category: "Python LSP",
        label: "Go to Definition",
        shortcut: "F12",
        disabled: !activeTab || !activeIsPython || lspStatus !== "ready",
        run: () => void handleGoToDefinitionCommand(),
      },
      {
        id: "lsp.references",
        category: "Python LSP",
        label: "Find All References",
        shortcut: "Shift+F12",
        disabled: !activeTab || !activeIsPython || lspStatus !== "ready",
        run: () => void handleFindReferences(),
      },
      {
        id: "lsp.rename",
        category: "Python LSP",
        label: "Rename Symbol",
        shortcut: "F2",
        disabled: !activeTab || !activeIsPython || lspStatus !== "ready",
        run: () => void handleOpenRenameSymbol(),
      },
      {
        id: "ruff.format",
        category: "Ruff",
        label: "Format Active Python File",
        disabled: !activeTab || !activeIsPython,
        run: () => void handleFormatActive(),
      },
      {
        id: "ruff.fix",
        category: "Ruff",
        label: "Fix Auto-Fixable Issues in Active Python File",
        disabled: !activeTab || !activeIsPython || fixingRuff,
        run: () => void handleFixActive(),
      },
      {
        id: "ruff.workspaceCheck",
        category: "Ruff",
        label: "Check Entire Workspace with Ruff",
        disabled: !workspace,
        run: () => {
          void pyforgeApi
            .ruffWorkspaceCheck()
            .then((res) => notify(res.output || `Ruff: ${res.issue_count} issue(s)`))
            .catch((err) => notify(err instanceof Error ? err.message : "Ruff check failed", true));
        },
      },
      {
        id: "ruff.workspaceFix",
        category: "Ruff",
        label: "Fix All Auto-Fixable Issues in Workspace",
        disabled: !workspace,
        run: () => {
          void pyforgeApi
            .ruffWorkspaceFix()
            .then((res) => notify(`Workspace Ruff Fix: ${res.output}`))
            .catch((err) => notify(err instanceof Error ? err.message : "Ruff fix failed", true));
        },
      },
      {
        id: "env.exportRequirements",
        category: "Python",
        label: "Export requirements.txt from Active .venv",
        disabled: !workspace,
        run: () => {
          void pyforgeApi
            .exportRequirements()
            .then((res) => notify(`Exported ${res.count} packages to ${res.path}`))
            .catch((err) =>
              notify(err instanceof Error ? err.message : "Failed to export requirements.txt", true),
            );
        },
      },
      {
        id: "drawer.database",
        category: "Tools",
        label: "Open SQLite Database Viewer",
        run: () => {
          setDrawerTab("database");
          setDrawerOpen(true);
        },
      },
      {
        id: "drawer.http",
        category: "Tools",
        label: "Open HTTP API Tester",
        run: () => {
          setDrawerTab("http");
          setDrawerOpen(true);
        },
      },
      {
        id: "drawer.docker",
        category: "Tools",
        label: "Open Docker / Compose Panel",
        run: () => {
          setDrawerTab("docker");
          setDrawerOpen(true);
        },
      },
      {
        id: "tests.coverage",
        category: "Tests",
        label: "Run Pytest Line Coverage",
        disabled: !workspace || coverageRunning,
        run: () => void handleRunCoverage(),
      },
      {
        id: "ai.explain",
        category: "AI",
        label: "Explain Traceback / Error with AI...",
        run: () => {
          const lastStderr = outputChunks
            .filter((c) => c.stream === "stderr")
            .map((c) => c.text)
            .join("")
            .trim();
          setAiErrorText(lastStderr);
          setAiExplainOpen(true);
        },
      },
      {
        id: "ruff.toggleFormatOnSave",
        category: "Ruff",
        label: `Format on Save: ${formatOnSave ? "Disable" : "Enable"}`,
        run: () => {
          const next = !formatOnSave;
          updateUserSettings({ ...userSettings, format_on_save: next });
          notify(`Ruff Format on Save ${next ? "enabled" : "disabled"}`);
        },
      },
      {
        id: "settings.open",
        category: "Settings",
        label: "Open PyForge Settings",
        shortcut: "Ctrl+,",
        run: () => setSettingsModalOpen(true),
      },
      {
        id: "help.book",
        category: "Help",
        label: "Open PyForge Engineering Book (PyForge.md)",
        run: () => {
          setDocsBookInitial("pyforge-book");
          setDocsBookOpen(true);
        },
      },
      {
        id: "help.guide",
        category: "Help",
        label: "Open PyForge User Guide",
        run: () => {
          setDocsBookInitial("user-guide");
          setDocsBookOpen(true);
        },
      },
      {
        id: "debug.start",
        category: "Debug",
        label: "Start Debugging Active Python File",
        shortcut: "F5",
        disabled:
          !activeTab ||
          !activeIsPython ||
          debugSession?.status === "running" ||
          debugSession?.status === "paused",
        run: () => void handleStartDebug(),
      },
      {
        id: "debug.stop",
        category: "Debug",
        label: "Stop Debugging",
        shortcut: "Shift+F5",
        disabled:
          !debugSession ||
          (debugSession.status !== "running" && debugSession.status !== "paused"),
        run: () => void handleDebugAction("stop"),
      },
      {
        id: "debug.restart",
        category: "Debug",
        label: "Restart Debugging",
        shortcut: "Ctrl+Shift+F5",
        disabled: !debugSession && (!activeTab || !activeIsPython),
        run: () => void handleRestartDebug(),
      },
      {
        id: "run.file",
        category: "Run",
        label: "Run Active Python File",
        shortcut: "Ctrl+Enter",
        disabled: !activeTab || !activeIsPython,
        run: () => activeTab && void handleRun("file", activeTab.path),
      },
      {
        id: "run.pytest",
        category: "Run",
        label: "Run pytest in Workspace",
        disabled: !workspace,
        run: () => void handleRun("pytest", "."),
      },
      {
        id: "run.configs",
        category: "Run",
        label: "Run Configurations: Manage & .env Loader",
        disabled: !workspace,
        run: () => setRunConfigModalOpen(true),
      },
      {
        id: "file.save",
        category: "File",
        label: "Save Active File",
        shortcut: "Ctrl+S",
        disabled: !activeTab,
        run: () => void handleSave(),
      },
      {
        id: "search.project",
        category: "Search",
        label: "Search Across Project",
        shortcut: "Ctrl+Shift+F",
        run: () => {
          setSidebarView("search");
          setSearchFocusSignal((n) => n + 1);
        },
      },
      {
        id: "git.panel",
        category: "Git",
        label: "Show Git Workbench (Source Control)",
        shortcut: "Ctrl+Shift+G",
        run: () => {
          setSidebarView("git");
          void refreshGit();
        },
      },
      {
        id: "git.stageAll",
        category: "Git",
        label: "Stage All Changes",
        disabled: !gitStatus?.is_repo || (gitStatus.changes.length === 0),
        run: () => void handleGitStage([]),
      },
      {
        id: "view.explorer",
        category: "View",
        label: "Show File Explorer",
        run: () => setSidebarView("explorer"),
      },
      {
        id: "view.splitRight",
        category: "View",
        label: "Split Editor Right (Side-by-Side)",
        disabled: !activeTab,
        run: () => handleToggleSplit("horizontal"),
      },
      {
        id: "view.splitDown",
        category: "View",
        label: "Split Editor Down (Stacked)",
        disabled: !activeTab,
        run: () => handleToggleSplit("vertical"),
      },
      {
        id: "view.splitClose",
        category: "View",
        label: "Close Split Editor",
        disabled: splitLayout === "none",
        run: () => handleCloseSplit(),
      },
      {
        id: "view.console",
        category: "View",
        label: drawerOpen && drawerTab === "run" ? "Hide Run Console" : "Show Run Console",
        run: () => {
          if (drawerOpen && drawerTab === "run") {
            setDrawerOpen(false);
          } else {
            setDrawerTab("run");
            setDrawerOpen(true);
          }
        },
      },
      {
        id: "terminal.toggle",
        category: "Terminal",
        label:
          drawerOpen && drawerTab === "terminal"
            ? "Hide Integrated Terminal"
            : "Show Integrated Terminal",
        shortcut: "Ctrl+`",
        run: () => {
          if (drawerOpen && drawerTab === "terminal") {
            setDrawerOpen(false);
          } else {
            setDrawerTab("terminal");
            setDrawerOpen(true);
          }
        },
      },
      {
        id: "terminal.restart",
        category: "Terminal",
        label: "Restart PTY Shell (Inherit Active Python Env)",
        disabled: !workspace,
        run: () => {
          setDrawerTab("terminal");
          setDrawerOpen(true);
          setTerminalRestartSignal((n) => n + 1);
        },
      },
      {
        id: "scratchpad.toggle",
        category: "Lab",
        label:
          drawerOpen && drawerTab === "scratchpad"
            ? "Hide Live Python Scratchpad"
            : "Show Live Python Scratchpad",
        run: () => {
          if (drawerOpen && drawerTab === "scratchpad") {
            setDrawerOpen(false);
          } else {
            setDrawerTab("scratchpad");
            setDrawerOpen(true);
          }
        },
      },
      {
        id: "scratchpad.reset",
        category: "Lab",
        label: "Reset Scratchpad Python Kernel",
        disabled: !workspace,
        run: () => void handleScratchpadReset(),
      },
      {
        id: "plugins.panel",
        category: "Plugins",
        label: "Show Python Plugins",
        run: () => {
          setSidebarView("plugins");
          void refreshPlugins();
        },
      },
      {
        id: "plugins.reload",
        category: "Plugins",
        label: "Reload Python Plugins",
        run: () => void handleReloadPlugins(),
      },
      ...plugins
        .filter((plugin) => plugin.enabled && plugin.loaded)
        .flatMap((plugin) =>
          plugin.commands.map((cmd) => ({
            id: `plugin:${plugin.id}:${cmd.id}`,
            category: `Plugin: ${plugin.name}`,
            label: cmd.title,
            disabled: !workspace,
            run: () => void handleRunPluginCommand(plugin.id, cmd.id),
          })),
        ),
      {
        id: "workspace.new",
        category: "Workspace",
        label: "New Python Project Wizard...",
        run: () => setNewProjectModalOpen(true),
      },
      {
        id: "view.packages",
        category: "Python",
        label: "Open Python Packages Browser",
        run: () => setSidebarView("packages"),
      },
      {
        id: "workspace.open",
        category: "Workspace",
        label: "Open Project Folder...",
        run: () => setWorkspaceModalOpen(true),
      },
      {
        id: "editor.markdownPreview",
        category: "Editor",
        label: `Markdown Live Preview: ${markdownPreviewOpen ? "Hide" : "Show"}`,
        shortcut: "Ctrl+Shift+V",
        disabled: !activeIsMarkdown,
        run: () => setMarkdownPreviewOpen((v) => !v),
      },
      {
        id: "editor.goToLine",
        category: "Editor",
        label: "Go to Line...",
        shortcut: "Ctrl+G",
        disabled: !activeTab,
        run: () => {
          setGoToLineInput(String(cursor.line));
          setGoToLineOpen(true);
        },
      },
      {
        id: "editor.toggleSpellCheck",
        category: "Editor",
        label: `Spell Check: ${spellCheckEnabled ? "Disable" : "Enable"}`,
        run: () => {
          setSpellCheckEnabled((prev) => {
            const next = !prev;
            notify(`Spell Check ${next ? "enabled" : "disabled"}`);
            return next;
          });
        },
      },
      {
        id: "app.checkUpdates",
        category: "PyForge",
        label: "Check for Updates",
        run: () => void handleCheckUpdates(true),
      },
      {
        id: "app.upgrade",
        category: "PyForge",
        label: "Upgrade & Restart PyForge",
        disabled: !updateInfo?.update_available || installingUpdate,
        run: () => void handleInstallUpdate(),
      },
    ],
    [
      activeTab,
      activeIsPython,
      lspStatus,
      formatOnSave,
      userSettings,
      workspace,
      drawerOpen,
      drawerTab,
      debugSession,
      gitStatus,
      plugins,
      updateUserSettings,
      handleGoToDefinitionCommand,
      handleFindReferences,
      handleOpenRenameSymbol,
      handleStartDebug,
      handleRestartDebug,
      handleDebugAction,
      handleCheckUpdates,
      handleInstallUpdate,
      updateInfo,
      installingUpdate,
      spellCheckEnabled,
      activeIsMarkdown,
      markdownPreviewOpen,
      cursor.line,
      handleGitStage,
      handleScratchpadReset,
      handleReloadPlugins,
      handleRunPluginCommand,
      handleFormatActive,
      handleFixActive,
      fixingRuff,
      handleToggleSplit,
      handleCloseSplit,
      splitLayout,
      handleRun,
      handleSave,
      refreshGit,
      refreshPlugins,
      notify,
    ],
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0F1115] text-[#E6E9F0] overflow-hidden">
      {/* Top Minimal Forge Header */}
      <header className="h-11 shrink-0 border-b border-[#252B3B] bg-[#151821] px-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 font-semibold tracking-tight text-sm select-none">
            <span className="h-6 w-6 rounded-md bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
            </span>
            <span>PyForge</span>
          </div>

          <span className="h-4 w-px bg-[#252B3B]" />

          <div className="relative" ref={fileMenuRef}>
            <button
              type="button"
              onClick={() => setFileMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={fileMenuOpen}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                fileMenuOpen
                  ? "bg-[#1F2533] border-amber-500/60 text-amber-300"
                  : "bg-[#1C202C] border-[#2B3347] hover:border-amber-500/60 text-[#D5DCEB]"
              }`}
            >
              <span>File</span>
              <ChevronDown className="h-3 w-3 text-[#8B95AB]" />
            </button>

            {fileMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 mt-1.5 w-52 rounded-lg border border-[#2B3347] bg-[#171B25] shadow-xl py-1 z-50 text-xs text-[#D5DCEB]"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={!workspace}
                  onClick={() => void handleMenuCreate("create_file")}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838] disabled:opacity-40 disabled:pointer-events-none"
                >
                  <FilePlus className="h-3.5 w-3.5 text-amber-400" />
                  <span>New File...</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!workspace}
                  onClick={() => void handleMenuCreate("create_dir")}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838] disabled:opacity-40 disabled:pointer-events-none"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
                  <span>New Folder...</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFileMenuOpen(false);
                    setNewProjectModalOpen(true);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  <span>New Project...</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFileMenuOpen(false);
                    setWorkspaceModalOpen(true);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838]"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-[#8B95AB]" />
                  <span>Open Folder...</span>
                </button>

                <div className="my-1 border-t border-[#252B3B]" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={!activeTab || !activeTabDirty}
                  onClick={() => {
                    setFileMenuOpen(false);
                    void handleSave();
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-[#222838] disabled:opacity-40 disabled:pointer-events-none"
                >
                  <span className="flex items-center gap-2">
                    <Save className="h-3.5 w-3.5 text-[#8B95AB]" />
                    <span>Save</span>
                  </span>
                  <kbd className="text-[10px] text-[#6F7B94]">Ctrl+S</kbd>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!tabs.some((t) => t.content !== t.savedContent)}
                  onClick={() => void handleMenuSaveAll()}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838] disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Save className="h-3.5 w-3.5 text-[#8B95AB]" />
                  <span>Save All</span>
                </button>

                <div className="my-1 border-t border-[#252B3B]" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={!activeTab}
                  onClick={() => void handleMenuDeleteActive()}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-300 hover:bg-rose-500/15 disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Active File...</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!activeTab}
                  onClick={() => {
                    setFileMenuOpen(false);
                    if (activeTab) handleCloseTab(activeTab.path);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838] disabled:opacity-40 disabled:pointer-events-none"
                >
                  <X className="h-3.5 w-3.5 text-[#8B95AB]" />
                  <span>Close Tab</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setWorkspaceModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-[#1C202C] border border-[#2B3347] hover:border-amber-500/60 text-[#D5DCEB] transition-colors max-w-44 truncate"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{workspace ? workspace.name : "Open Folder..."}</span>
          </button>
        </div>

        {/* Center Command Forge Trigger + Mode Switcher */}
        <div className="hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={() => openPalette("files")}
            className="flex items-center gap-2 px-3 py-1 rounded-md bg-[#0F1115] border border-[#252B3B] hover:border-amber-500/50 text-xs text-[#8B95AB] hover:text-[#E6E9F0] transition-colors w-64 justify-between"
            title="Open Command Forge (Ctrl+P / Ctrl+Shift+P)"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Command className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Command Forge...</span>
            </span>
            <kbd className="text-[10px] font-mono-code text-[#6F7B94] bg-[#171B25] px-1.5 py-0.2 rounded border border-[#252B3B]">
              Ctrl+P
            </kbd>
          </button>

          <div className="flex items-center rounded-md bg-[#0F1115] p-0.5 border border-[#252B3B] text-xs">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className={`px-2.5 py-0.5 rounded transition-colors ${
                !drawerOpen
                  ? "bg-[#1F2533] text-amber-300 font-medium"
                  : "text-[#8B95AB] hover:text-white"
              }`}
            >
              Code
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerTab("run");
                setDrawerOpen(true);
              }}
              className={`px-2.5 py-0.5 rounded transition-colors flex items-center gap-1 ${
                drawerOpen && drawerTab === "run"
                  ? "bg-[#1F2533] text-amber-300 font-medium"
                  : "text-[#8B95AB] hover:text-white"
              }`}
            >
              <Play className="h-3 w-3" />
              Run
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerTab("scratchpad");
                setDrawerOpen(true);
              }}
              title="Live Python Scratchpad & # %% Cell Runner"
              className={`px-2.5 py-0.5 rounded transition-colors flex items-center gap-1 ${
                drawerOpen && drawerTab === "scratchpad"
                  ? "bg-[#1F2533] text-amber-300 font-medium"
                  : "text-[#8B95AB] hover:text-white"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Lab
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerTab("terminal");
                setDrawerOpen(true);
              }}
              title="Integrated PTY Terminal (Ctrl+`)"
              className={`px-2.5 py-0.5 rounded transition-colors flex items-center gap-1 ${
                drawerOpen && drawerTab === "terminal"
                  ? "bg-[#1F2533] text-amber-300 font-medium"
                  : "text-[#8B95AB] hover:text-white"
              }`}
            >
              <Terminal className="h-3 w-3" />
              Terminal
            </button>
          </div>
        </div>

        {/* Right Quick Actions */}
        <div className="flex items-center gap-1.5">
          {activeIsPython && (
            <button
              type="button"
              onClick={() => void handleFormatActive()}
              title="Format with Ruff"
              className="flex items-center gap-1 px-2 py-1 rounded-md text-xs border border-[#2B3347] bg-[#1C202C] hover:border-amber-500/50 text-amber-200"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden lg:inline">Format</span>
            </button>
          )}

          <button
            type="button"
            disabled={!activeTab || !activeTabDirty}
            onClick={() => void handleSave()}
            title="Save file (Ctrl+S)"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border border-[#2B3347] bg-[#1C202C] hover:border-amber-500/50 text-[#D5DCEB] disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>

          <button
            type="button"
            disabled={!workspace}
            onClick={() => void handleRun("pytest", ".")}
            title="Run pytest in workspace"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border border-[#2B3347] bg-[#1C202C] hover:border-sky-400/60 text-sky-300 disabled:opacity-40"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            pytest
          </button>

          <button
            type="button"
            disabled={
              !activeTab ||
              !activeIsPython ||
              debugSession?.status === "running" ||
              debugSession?.status === "paused"
            }
            onClick={() => void handleStartDebug()}
            title="Debug active Python file (F5)"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 disabled:opacity-40 transition-colors"
          >
            <Bug className="h-3.5 w-3.5" />
            Debug
          </button>

          <div className="flex items-center gap-1">
            <div className="relative flex items-center">
              <select
                aria-label="Run Configuration"
                disabled={!workspace}
                value={selectedRunConfigId ?? ""}
                onChange={(e) => setSelectedRunConfigId(e.target.value || null)}
                className="max-w-36 appearance-none rounded-md border border-[#2B3347] bg-[#1C202C] pl-2.5 pr-6 py-1 text-xs text-[#D6DCE8] focus:border-amber-400 focus:outline-none disabled:opacity-40"
              >
                <option value="">Active File</option>
                {runConfigs.map((cfg) => (
                  <option key={cfg.id} value={cfg.id}>
                    {cfg.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 text-[#8B95AB]" />
            </div>
            <button
              type="button"
              disabled={!workspace}
              title="Edit Run Configurations & .env"
              aria-label="Edit Run Configurations"
              onClick={() => setRunConfigModalOpen(true)}
              className="p-1.5 rounded-md border border-[#2B3347] bg-[#1C202C] text-[#8B95AB] hover:text-amber-300 hover:border-amber-500/40 disabled:opacity-40"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={
                !workspace || (!selectedRunConfigId && (!activeTab || !activeIsPython))
              }
              onClick={() => {
                const cfg = runConfigs.find((c) => c.id === selectedRunConfigId);
                if (cfg) {
                  void handleRun(cfg.mode, cfg.target, cfg.args, cfg.cwd, cfg.env_file);
                } else if (activeTab) {
                  void handleRun("file", activeTab.path);
                }
              }}
              title="Run selected configuration or active Python file (Ctrl+Enter)"
              className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-amber-500 text-[#0F1115] hover:bg-amber-400 disabled:opacity-40 transition-colors"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Run
            </button>
          </div>
        </div>
      </header>

      {/* Main Workbench */}
      <div className="flex-1 flex min-h-0">
        {/* Slim Left Activity Rail */}
        <nav
          aria-label="Workspace tools"
          className="w-11 shrink-0 border-r border-[#252B3B] bg-[#11141B] py-2 flex flex-col items-center gap-1.5 select-none"
        >
          <button
            type="button"
            title="File Explorer"
            aria-label="File Explorer"
            aria-pressed={sidebarView === "explorer"}
            onClick={() => setSidebarView("explorer")}
            className={`p-2 rounded-md transition-colors ${
              sidebarView === "explorer"
                ? "bg-amber-500/15 text-amber-400"
                : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
            }`}
          >
            <Files className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Search in Project (Ctrl+Shift+F)"
            aria-label="Search in Project"
            aria-pressed={sidebarView === "search"}
            onClick={() => {
              setSidebarView("search");
              setSearchFocusSignal((n) => n + 1);
            }}
            className={`p-2 rounded-md transition-colors ${
              sidebarView === "search"
                ? "bg-amber-500/15 text-amber-400"
                : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
            }`}
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Source Control / Git Workbench (Ctrl+Shift+G)"
            aria-label="Source Control"
            aria-pressed={sidebarView === "git"}
            onClick={() => {
              setSidebarView("git");
              void refreshGit();
            }}
            className={`relative p-2 rounded-md transition-colors ${
              sidebarView === "git"
                ? "bg-amber-500/15 text-amber-400"
                : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
            }`}
          >
            <GitBranch className="h-4 w-4" />
            {gitStatus && gitStatus.changes.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-[#0F1115] text-[9px] font-bold flex items-center justify-center">
                {gitStatus.changes.length > 99 ? "99+" : gitStatus.changes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            title="Visual Python Debugger (F5)"
            aria-label="Visual Python Debugger"
            aria-pressed={sidebarView === "debug"}
            onClick={() => setSidebarView("debug")}
            className={`relative p-2 rounded-md transition-colors ${
              sidebarView === "debug"
                ? "bg-amber-500/15 text-amber-400"
                : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
            }`}
          >
            <Bug className="h-4 w-4" />
            {(debugSession?.status === "running" || debugSession?.status === "paused") && (
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
            )}
          </button>

          <button
            type="button"
            title="Test Explorer"
            aria-label="Test Explorer"
            aria-pressed={sidebarView === "tests"}
            onClick={() => {
              setSidebarView("tests");
              if (workspace && testCases.length === 0) {
                void handleDiscoverTests();
              }
            }}
            className={`relative p-2 rounded-md transition-colors ${
              sidebarView === "tests"
                ? "bg-amber-500/15 text-amber-400"
                : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
            }`}
          >
            <FlaskConical className="h-4 w-4" />
            {lastTestRun && lastTestRun.failed + lastTestRun.errors > 0 && (
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-rose-400" />
            )}
          </button>

          <button
            type="button"
            title="Python Packages"
            aria-label="Python Packages"
            aria-pressed={sidebarView === "packages"}
            onClick={() => setSidebarView("packages")}
            className={`p-2 rounded-md transition-colors ${
              sidebarView === "packages"
                ? "bg-amber-500/15 text-amber-400"
                : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
            }`}
          >
            <Package className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Python Plugins"
            aria-label="Python Plugins"
            aria-pressed={sidebarView === "plugins"}
            onClick={() => {
              setSidebarView("plugins");
              void refreshPlugins();
            }}
            className={`p-2 rounded-md transition-colors ${
              sidebarView === "plugins"
                ? "bg-amber-500/15 text-amber-400"
                : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
            }`}
          >
            <Puzzle className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Command Forge (Ctrl+Shift+P)"
            aria-label="Command Forge"
            onClick={() => openPalette("commands")}
            className="p-2 rounded-md text-[#6F7B94] hover:text-amber-300 hover:bg-[#1C202C] transition-colors"
          >
            <Command className="h-4 w-4" />
          </button>

          <div className="mt-auto">
            <button
              type="button"
              title="PyForge Engineering Book & User Guide"
              aria-label="PyForge Documentation"
              onClick={() => {
                setDocsBookInitial("pyforge-book");
                setDocsBookOpen(true);
              }}
              className="p-2 rounded-md text-[#6F7B94] hover:text-amber-300 hover:bg-[#1C202C] transition-colors"
            >
              <BookOpen className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="PyForge Settings (Ctrl+,)"
              aria-label="PyForge Settings"
              onClick={() => setSettingsModalOpen(true)}
              className="p-2 rounded-md text-[#6F7B94] hover:text-amber-300 hover:bg-[#1C202C] transition-colors"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </nav>

        {sidebarView === "explorer" ? (
          <FileExplorer
            workspaceName={workspace?.name ?? null}
            activeFilePath={activePath}
            refreshSignal={refreshSignal}
            onOpenFile={(path) => void handleOpenFile(path)}
            onNotify={notify}
          />
        ) : sidebarView === "search" ? (
          <SearchPanel
            workspaceName={workspace?.name ?? null}
            focusSignal={searchFocusSignal}
            onJumpToMatch={(path, line, col) => void handleOpenFile(path, line, col)}
            onFilesReplaced={(paths, totalReplacements, filesChanged) => {
              notify(
                `Replaced ${totalReplacements} ${
                  totalReplacements === 1 ? "occurrence" : "occurrences"
                } across ${filesChanged} ${filesChanged === 1 ? "file" : "files"}`,
              );
              const openSet = new Set(paths);
              void (async () => {
                for (const tab of tabs) {
                  if (!openSet.has(tab.path)) continue;
                  try {
                    const fresh = await pyforgeApi.readFile(tab.path);
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.path === tab.path
                          ? { ...t, content: fresh.content, savedContent: fresh.content, mtime: fresh.mtime }
                          : t,
                      ),
                    );
                    lspClientRef.current?.syncDocument(tab.path, fresh.content);
                  } catch {
                    // Ignore transient reload error
                  }
                }
              })();
            }}
          />
        ) : sidebarView === "git" ? (
          <GitPanel
            status={gitStatus}
            commits={gitCommits}
            accounts={gitAccounts}
            activeDiffPath={activeDiff?.path ?? null}
            loading={gitLoading}
            onRefresh={() => void refreshGit()}
            onOpenAccounts={() => setGitAccountsModalOpen(true)}
            onOpenDiff={(path, staged) => void handleOpenGitDiff(path, staged)}
            onOpenFile={(path) => void handleOpenFile(path)}
            onStage={(paths) => void handleGitStage(paths)}
            onUnstage={(paths) => void handleGitUnstage(paths)}
            onCommit={handleGitCommit}
            onPull={handleGitPull}
            onPush={handleGitPush}
          />
        ) : sidebarView === "debug" ? (
          <DebugPanel
            activeFilePath={activePath}
            session={debugSession}
            frames={debugFrames}
            selectedFrameId={selectedFrameId}
            breakpointsByPath={breakpointsByPath}
            breakpointMetaByPath={breakpointMetaByPath}
            onStartDebug={() => void handleStartDebug()}
            onRestartDebug={() => void handleRestartDebug()}
            onAction={(action) => void handleDebugAction(action)}
            onSelectFrame={handleSelectDebugFrame}
            onJumpToBreakpoint={(path, line) => void handleOpenFile(path, line, 1)}
            onRemoveBreakpoint={handleToggleBreakpoint}
            onUpdateBreakpointMeta={handleUpdateBreakpointMeta}
          />
        ) : sidebarView === "tests" ? (
          <aside className="w-64 shrink-0 border-r border-[#252B3B] bg-[#141720] flex flex-col">
            <TestExplorerPanel
              workspaceOpen={Boolean(workspace)}
              tests={testCases}
              lastRun={lastTestRun}
              coverage={coverageData}
              coverageRunning={coverageRunning}
              discovering={testsDiscovering}
              running={testsRunning}
              available={testsAvailable}
              error={testsError}
              onDiscover={() => void handleDiscoverTests()}
              onRunTests={(nodeIds) => void handleRunStructuredTests(nodeIds)}
              onRunCoverage={() => void handleRunCoverage()}
              onJumpToLocation={(file, line) => void handleOpenFile(file, line ?? 1, 1)}
            />
          </aside>
        ) : sidebarView === "packages" ? (
          <PackagesPanel
            activeEnvExecutable={workspace?.active_env ?? null}
            onNotify={notify}
          />
        ) : (
          <PluginsPanel
            plugins={plugins}
            lastResult={lastPluginResult}
            runningKey={pluginRunningKey}
            loading={pluginsLoading}
            onReload={() => void handleReloadPlugins()}
            onToggle={(id, enabled) => void handleTogglePlugin(id, enabled)}
            onRunCommand={(pid, cid) => void handleRunPluginCommand(pid, cid)}
            onInstall={handleInstallPlugin}
            onUninstall={handleUninstallPlugin}
            onJumpToLocation={(path, line) => void handleOpenFile(path, line, 1)}
          />
        )}

        <main className="flex-1 flex flex-col min-w-0 bg-[#0F1115]">
          {/* Editor Tabs */}
          {tabs.length > 0 && (
            <div className="h-9 shrink-0 border-b border-[#252B3B] bg-[#13161E] flex items-center justify-between">
              <div className="flex items-center h-full overflow-x-auto min-w-0">
                {tabs.map((tab) => {
                  const isActive = tab.path === activePath;
                  const isDirty = tab.content !== tab.savedContent;
                  const diagCount = (diagnosticsByPath[tab.path] ?? []).length;
                  return (
                    <div
                      key={tab.path}
                      onClick={() => {
                        setActiveDiff(null);
                        setFocusedPane("primary");
                        setActivePath(tab.path);
                      }}
                      className={`group h-full px-3 flex items-center gap-2 border-r border-[#252B3B] text-xs cursor-pointer select-none shrink-0 ${
                        isActive
                          ? "bg-[#0F1115] text-white border-t-2 border-t-amber-400"
                          : "text-[#8B95AB] hover:bg-[#191E2A] hover:text-[#D5DCEB]"
                      }`}
                    >
                      <span className="truncate max-w-44">{tab.name}</span>
                      {diagCount > 0 && (
                        <span className="px-1 rounded text-[10px] font-mono-code bg-amber-500/20 text-amber-300">
                          {diagCount}
                        </span>
                      )}
                      {isDirty && (
                        <span
                          title="Unsaved changes"
                          className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0"
                        />
                      )}
                      <button
                        type="button"
                        aria-label={`Close ${tab.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCloseTab(tab.path);
                        }}
                        className="p-0.5 rounded hover:bg-[#252B3B] text-[#6F7B94] hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-0.5 px-2 shrink-0 border-l border-[#252B3B] h-full">
                {activeIsMarkdown && (
                  <button
                    type="button"
                    title="Toggle Markdown Live Preview (Ctrl+Shift+V)"
                    aria-label="Toggle Markdown Live Preview"
                    aria-pressed={markdownPreviewOpen}
                    onClick={() => setMarkdownPreviewOpen((v) => !v)}
                    className={`px-2 py-1 rounded text-[11px] inline-flex items-center gap-1 transition-colors ${
                      markdownPreviewOpen
                        ? "bg-amber-500/15 text-amber-300"
                        : "text-[#8B95AB] hover:text-white hover:bg-[#1C202C]"
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Preview
                  </button>
                )}
                <button
                  type="button"
                  title="Split Editor Right"
                  aria-label="Split Editor Right"
                  aria-pressed={splitLayout === "horizontal"}
                  onClick={() => handleToggleSplit("horizontal")}
                  className={`p-1.5 rounded transition-colors ${
                    splitLayout === "horizontal"
                      ? "bg-amber-500/15 text-amber-300"
                      : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Split Editor Down"
                  aria-label="Split Editor Down"
                  aria-pressed={splitLayout === "vertical"}
                  onClick={() => handleToggleSplit("vertical")}
                  className={`p-1.5 rounded transition-colors ${
                    splitLayout === "vertical"
                      ? "bg-amber-500/15 text-amber-300"
                      : "text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
                  }`}
                >
                  <Rows2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Code Canvas, Git Diff Viewer, or Minimal Forge Welcome */}
          <div className="flex-1 min-h-0 relative flex flex-col">
            <div
              className={`flex-1 min-h-0 relative flex ${
                splitLayout === "vertical" ? "flex-col" : "flex-row"
              }`}
            >
              <div
                className="flex-1 min-w-0 min-h-0 relative"
                onMouseDown={() => setFocusedPane("primary")}
              >
                {activeDiff ? (
                  <DiffViewer
                    diffData={activeDiff}
                    onStageToggle={(path, staged) =>
                      staged ? void handleGitUnstage([path]) : void handleGitStage([path])
                    }
                    onStageHunk={(patch, reverse) => void handleGitStageHunk(patch, reverse)}
                    onOpenFile={(path) => void handleOpenFile(path)}
                    onClose={() => setActiveDiff(null)}
                  />
                ) : primaryTab ? (
                  <div className="h-full flex flex-col min-h-0">
                    <EditorBreadcrumbs
                      filePath={primaryTab.path}
                      content={primaryTab.content}
                      cursorLine={cursor.line}
                      onOpenGoToLine={() => {
                        setGoToLineInput(String(cursor.line));
                        setGoToLineOpen(true);
                      }}
                    />
                    <div className="flex-1 min-h-0">
                      <CodeEditor
                        filePath={primaryTab.path}
                        value={primaryTab.content}
                        diagnostics={diagnosticsByPath[primaryTab.path] ?? []}
                        blameLines={blameByPath[primaryTab.path] ?? []}
                        coverageMissingLines={
                          coverageData?.files.find((f) => f.path === primaryTab.path)?.missing_lines ??
                          []
                        }
                        keymapPreset={userSettings.keymap_preset}
                        spellCheckEnabled={spellCheckEnabled}
                        breakpoints={breakpointsByPath[primaryTab.path] ?? []}
                        activeDebugLine={
                          debugSession?.status === "paused"
                            ? (() => {
                                const frame =
                                  debugFrames.find((f) => f.id === selectedFrameId) ?? debugFrames[0];
                                return frame && frame.path === primaryTab.path ? frame.line : null;
                              })()
                            : null
                        }
                        jumpTarget={focusedPane === "primary" ? jumpTarget : null}
                        lspClient={getLspClientForPath(primaryTab.path)}
                        onToggleBreakpoint={(line) => handleToggleBreakpoint(primaryTab.path, line)}
                        onNavigateDefinition={handleNavigateDefinition}
                        onFindReferences={(line, col) => void handleFindReferences(line, col)}
                        onRenameSymbol={(line, col, hint) => void handleOpenRenameSymbol(line, col, hint)}
                        onRunSelectionOrCell={(code, label) => void handleScratchpadExec(code, label)}
                        onQuickFix={() => void handleFixActive(primaryTab.path)}
                        onChange={(next) => handleContentChangeForPath(primaryTab.path, next)}
                        onSave={() => void handleSave(primaryTab.path)}
                        onRun={() => {
                          if (isPythonPath(primaryTab.path)) {
                            void handleRun("file", primaryTab.path);
                          }
                        }}
                        onCursorChange={(line, col) => setCursor({ line, col })}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center p-8 text-center select-none">
                    <div className="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mb-4">
                      <Flame className="h-7 w-7 text-amber-400" />
                    </div>
                    <h1 className="text-xl font-semibold tracking-tight text-white">PyForge</h1>
                    <p className="mt-1.5 text-xs text-[#8B95AB] max-w-sm leading-relaxed">
                      A Python-first workbench built for fast editing, effortless virtual environments,
                      Ruff intelligence, and instant execution.
                    </p>

                    <div className="mt-6 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setNewProjectModalOpen(true)}
                        className="px-4 py-2 rounded-md bg-amber-500 text-[#0F1115] text-xs font-semibold hover:bg-amber-400 transition-colors"
                      >
                        New Project
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceModalOpen(true)}
                        className="px-4 py-2 rounded-md border border-[#2B3347] bg-[#181C26] text-[#D5DCEB] text-xs hover:border-amber-500/50 transition-colors"
                      >
                        Open Project Folder
                      </button>
                      {workspace && (
                        <button
                          type="button"
                          onClick={() => openPalette("files")}
                          className="px-4 py-2 rounded-md border border-[#2B3347] bg-[#181C26] text-[#D5DCEB] text-xs hover:border-amber-500/50 transition-colors"
                        >
                          Quick Open (Ctrl+P)
                        </button>
                      )}
                    </div>

                    {backendOnline === false && (
                      <div className="mt-6 max-w-md rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-left text-xs text-rose-200">
                        <div className="font-semibold text-rose-300">Backend offline</div>
                        <p className="mt-1 text-rose-200/80">
                          Start the Python Core Engine with{" "}
                          <code className="font-mono-code text-amber-300">
                            uv run --directory backend pyforge-backend
                          </code>{" "}
                          then refresh.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {markdownPreviewOpen &&
                !activeDiff &&
                primaryTab &&
                /\.(md|mdx)$/i.test(primaryTab.path) && (
                  <MarkdownPreview
                    filePath={primaryTab.path}
                    content={primaryTab.content}
                    onOpenRelativeFile={(relPath) => void handleOpenFile(relPath)}
                    onClose={() => setMarkdownPreviewOpen(false)}
                  />
                )}

              {splitLayout !== "none" && secondaryTab && (
                <div
                  onMouseDown={() => setFocusedPane("secondary")}
                  className={`flex-1 min-w-0 min-h-0 flex flex-col bg-[#0F1115] ${
                    splitLayout === "vertical"
                      ? "border-t border-[#252B3B]"
                      : "border-l border-[#252B3B]"
                  } ${focusedPane === "secondary" ? "ring-1 ring-inset ring-amber-500/30" : ""}`}
                >
                  <div className="h-8 shrink-0 px-2 bg-[#13161E] border-b border-[#252B3B] flex items-center justify-between gap-2 select-none">
                    <div className="flex items-center gap-1 overflow-x-auto min-w-0">
                      {tabs.map((tab) => {
                        const isSecActive = tab.path === secondaryTab.path;
                        return (
                          <button
                            key={`sec:${tab.path}`}
                            type="button"
                            onClick={() => {
                              setFocusedPane("secondary");
                              setSecondaryPath(tab.path);
                            }}
                            className={`px-2 py-1 rounded text-[11px] truncate max-w-36 transition-colors ${
                              isSecActive
                                ? "bg-[#1F2533] text-amber-300 font-medium"
                                : "text-[#8B95AB] hover:text-white hover:bg-[#191E2A]"
                            }`}
                          >
                            {tab.name}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      title="Close Split Editor"
                      aria-label="Close Split Editor"
                      onClick={handleCloseSplit}
                      className="p-1 rounded text-[#6F7B94] hover:text-white hover:bg-[#252B3B] shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 relative">
                    <CodeEditor
                      filePath={secondaryTab.path}
                      value={secondaryTab.content}
                      diagnostics={diagnosticsByPath[secondaryTab.path] ?? []}
                      blameLines={blameByPath[secondaryTab.path] ?? []}
                      coverageMissingLines={
                        coverageData?.files.find((f) => f.path === secondaryTab.path)
                          ?.missing_lines ?? []
                      }
                      keymapPreset={userSettings.keymap_preset}
                      spellCheckEnabled={spellCheckEnabled}
                      breakpoints={breakpointsByPath[secondaryTab.path] ?? []}
                      activeDebugLine={
                        debugSession?.status === "paused"
                          ? (() => {
                              const frame =
                                debugFrames.find((f) => f.id === selectedFrameId) ?? debugFrames[0];
                              return frame && frame.path === secondaryTab.path ? frame.line : null;
                            })()
                          : null
                      }
                      jumpTarget={focusedPane === "secondary" ? jumpTarget : null}
                      lspClient={getLspClientForPath(secondaryTab.path)}
                      onToggleBreakpoint={(line) => handleToggleBreakpoint(secondaryTab.path, line)}
                      onNavigateDefinition={handleNavigateDefinition}
                      onFindReferences={(line, col) => void handleFindReferences(line, col)}
                      onRenameSymbol={(line, col, hint) =>
                        void handleOpenRenameSymbol(line, col, hint)
                      }
                      onRunSelectionOrCell={(code, label) => void handleScratchpadExec(code, label)}
                      onQuickFix={() => void handleFixActive(secondaryTab.path)}
                      onChange={(next) => handleContentChangeForPath(secondaryTab.path, next)}
                      onSave={() => void handleSave(secondaryTab.path)}
                      onRun={() => {
                        if (isPythonPath(secondaryTab.path)) {
                          void handleRun("file", secondaryTab.path);
                        }
                      }}
                      onCursorChange={(line, col) => setCursor({ line, col })}
                    />
                  </div>
                </div>
              )}
            </div>

            {toast && (
              <div
                className={`absolute bottom-4 right-4 z-40 px-3 py-2 rounded-md border text-xs shadow-lg ${
                  toast.isError
                    ? "bg-rose-950/90 border-rose-500/40 text-rose-200"
                    : "bg-[#191E2A]/95 border-amber-500/40 text-amber-100"
                }`}
              >
                {toast.text}
              </div>
            )}
          </div>

          <BottomDrawer
            isOpen={drawerOpen}
            activeTab={drawerTab}
            workspacePath={workspace?.path ?? null}
            terminalRestartSignal={terminalRestartSignal}
            runSession={runSession}
            runChunks={outputChunks}
            scratchpadEntries={scratchpadEntries}
            scratchpadVars={scratchpadVars}
            scratchpadExecuting={scratchpadExecuting}
            referencesLabel={referencesLabel}
            referencesLocations={referencesLocations}
            referencesLoading={referencesLoading}
            onSelectTab={(tab) => {
              setDrawerTab(tab);
              setDrawerOpen(true);
            }}
            onNavigateReference={(loc) => handleNavigateDefinition(loc)}
            onStopRun={() => void handleStopRun()}
            onClearRun={() => setOutputChunks([])}
            onScratchpadExec={handleScratchpadExec}
            onScratchpadReset={() => void handleScratchpadReset()}
            onScratchpadClear={() => setScratchpadEntries([])}
            onClose={() => setDrawerOpen(false)}
            onNotify={notify}
            onExplainRunError={(errText) => {
              setAiErrorText(errText);
              setAiExplainOpen(true);
            }}
          />
        </main>
      </div>

      {/* Bottom Status Bar with Smart Python Environment Ribbon, Git Branch & Ruff Problems */}
      <footer className="h-7 shrink-0 border-t border-[#252B3B] bg-[#151821] px-2.5 flex items-center justify-between text-[11px] text-[#8B95AB] select-none">
        <div className="flex items-center gap-2.5">
          <BranchSwitcher
            status={gitStatus}
            branches={gitBranches}
            onCheckout={handleGitCheckout}
            onOpenPopover={() => void refreshGit()}
          />
          {gitStatus?.is_repo && <span className="h-3 w-px bg-[#252B3B]" />}
          <EnvRibbon
            envs={envs}
            onSelectEnv={(exe) => void handleSelectEnv(exe)}
            onNotify={notify}
          />
          <span className="h-3 w-px bg-[#252B3B]" />
          <ProblemsPopover
            diagnostics={activeDiagnostics}
            isPythonFile={activeIsPython}
            onJumpToDiagnostic={(line, col) => {
              jumpCounterRef.current += 1;
              setJumpTarget({ line, col, seq: jumpCounterRef.current });
            }}
            onFixAll={() => void handleFixActive()}
            fixing={fixingRuff}
          />
          <button
            type="button"
            onClick={() =>
              updateUserSettings({ ...userSettings, format_on_save: !formatOnSave })
            }
            title="Toggle Ruff Format on Save"
            className={`hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[#222838] transition-colors ${
              formatOnSave ? "text-amber-300/90" : "text-[#6F7B94]"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            Fmt: {formatOnSave ? "On" : "Off"}
          </button>
          {userSettings.auto_save && (
            <span className="hidden xl:inline text-emerald-400/80">Auto-Save</span>
          )}
          <span className="h-3 w-px bg-[#252B3B]" />
          <span
            className="hidden md:inline-flex items-center gap-1.5"
            title="Python Language Server (basedpyright)"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                lspStatus === "ready"
                  ? "bg-emerald-400"
                  : lspStatus === "connecting"
                    ? "bg-amber-400 animate-pulse"
                    : "bg-[#525C73]"
              }`}
            />
            {lspStatus === "ready"
              ? "LSP: basedpyright"
              : lspStatus === "connecting"
                ? "LSP: starting..."
                : lspStatus === "unavailable"
                  ? "LSP: unavailable"
                  : "LSP: idle"}
          </span>
          <span className="h-3 w-px bg-[#252B3B]" />
          <span className="flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendOnline
                  ? "bg-emerald-400"
                  : backendOnline === false
                    ? "bg-rose-400"
                    : "bg-amber-400"
              }`}
            />
            {backendOnline
              ? `${isTauriRuntime() ? "Desktop" : "Engine"} v${backendVersion}`
              : backendOnline === false
                ? "Engine Offline"
                : "Connecting..."}
          </span>
          {pluginWidgets.map((widget) => (
            <span
              key={widget.plugin_id}
              title={widget.tooltip || widget.plugin_id}
              className="px-1.5 py-0.5 rounded bg-[#1C202C] border border-[#2B3347] text-[10px] text-[#C5CDDE]"
            >
              {widget.label}
            </span>
          ))}
          {updateInfo?.update_available && updateInfo.latest_version && (
            <button
              type="button"
              disabled={installingUpdate}
              onClick={() => void handleInstallUpdate()}
              className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-medium hover:bg-amber-500/30 disabled:opacity-50"
              title={`Click to upgrade to PyForge v${updateInfo.latest_version}`}
            >
              {installingUpdate
                ? updateProgress !== null
                  ? `Installing ${updateProgress}%...`
                  : "Downloading..."
                : `Upgrade to v${updateInfo.latest_version}`}
            </button>
          )}
        </div>

        <div className="flex items-center gap-4">
          {activeTab && (
            <>
              <span>
                Ln {cursor.line}, Col {cursor.col}
              </span>
              <span>{languageLabel(activeTab.path)}</span>
              <span>UTF-8</span>
            </>
          )}
          <span className="hidden lg:inline text-[#5F6A82]">
            Ctrl+P Open · Ctrl+Shift+F Search · Ctrl+S Save
          </span>
        </div>
      </footer>

      <WorkspaceModal
        isOpen={workspaceModalOpen}
        recent={recent}
        currentPath={workspace?.path ?? null}
        onClose={() => setWorkspaceModalOpen(false)}
        onOpenPath={handleOpenWorkspace}
      />

      <NewProjectModal
        isOpen={newProjectModalOpen}
        defaultParentDir={
          workspace?.path ? workspace.path.split("/").slice(0, -1).join("/") || "/" : null
        }
        onClose={() => setNewProjectModalOpen(false)}
        onCreated={async (res, entryFile) => {
          setTabs([]);
          setActivePath(null);
          await refreshMetadata();
          await handleOpenFile(entryFile);
          if (res.warnings.length > 0) {
            notify(`Created ${res.workspace.name} (${res.warnings[0]})`, true);
          } else {
            notify(`Created ${res.workspace.name}`);
          }
        }}
      />

      <CommandForge
        isOpen={paletteOpen}
        mode={paletteMode}
        files={fileIndex}
        commands={forgeCommands}
        onClose={() => setPaletteOpen(false)}
        onSelectFile={(path) => void handleOpenFile(path)}
      />

      {aiExplainOpen && (
        <AiExplainModal
          isOpen={aiExplainOpen}
          initialErrorText={aiErrorText}
          codeContext={activeTab?.content ?? ""}
          onClose={() => setAiExplainOpen(false)}
        />
      )}

      {goToLineOpen && activeTab && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number.parseInt(goToLineInput, 10);
              if (!Number.isNaN(parsed) && parsed >= 1) {
                jumpCounterRef.current += 1;
                setJumpTarget({ line: parsed, col: 1, seq: jumpCounterRef.current });
              }
              setGoToLineOpen(false);
            }}
            className="w-full max-w-xs rounded-lg border border-[#2A3144] bg-[#151821] p-3 shadow-2xl space-y-2"
          >
            <label htmlFor="goto-line-input" className="block text-xs font-medium text-[#E6E9F0]">
              Go to Line in <span className="text-amber-300">{activeTab.name}</span>
            </label>
            <div className="flex gap-2">
              <input
                id="goto-line-input"
                type="number"
                min={1}
                autoFocus
                value={goToLineInput}
                onChange={(e) => setGoToLineInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setGoToLineOpen(false);
                }}
                className="flex-1 rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 text-xs font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-amber-500 text-[#0F1115] text-xs font-semibold hover:bg-amber-400"
              >
                Go
              </button>
            </div>
          </form>
        </div>
      )}

      <SettingsModal
        isOpen={settingsModalOpen}
        settings={userSettings}
        lspServers={lspServers}
        pluginThemes={pluginThemes}
        updateInfo={updateInfo}
        checkingUpdates={checkingUpdates}
        onCheckUpdates={() => void handleCheckUpdates(true)}
        onInstallUpdate={() => void handleInstallUpdate()}
        installingUpdate={installingUpdate}
        updateProgress={updateProgress}
        updateInstallMessage={updateInstallMessage}
        crashReports={crashReports}
        onRefreshCrashReports={() => void handleRefreshCrashReports()}
        onClearCrashReports={() => void handleClearCrashReports()}
        onUpdate={updateUserSettings}
        onSaveLspServers={handleSaveLspServers}
        onClose={() => setSettingsModalOpen(false)}
      />

      <DocsBookModal
        isOpen={docsBookOpen}
        initialDoc={docsBookInitial}
        onClose={() => setDocsBookOpen(false)}
      />

      <RunConfigModal
        isOpen={runConfigModalOpen}
        configs={runConfigs}
        selectedConfigId={selectedRunConfigId}
        defaultTarget={activeTab?.path ?? "main.py"}
        onSelectConfig={setSelectedRunConfigId}
        onSaveConfig={handleSaveRunConfig}
        onDeleteConfig={handleDeleteRunConfig}
        onRunConfig={(cfg) =>
          void handleRun(cfg.mode, cfg.target, cfg.args, cfg.cwd, cfg.env_file)
        }
        onClose={() => setRunConfigModalOpen(false)}
      />

      <RenameSymbolModal
        isOpen={renameTarget !== null}
        initialName={renameTarget?.initialName ?? ""}
        filePath={renameTarget?.path ?? ""}
        line={renameTarget?.line ?? 1}
        col={renameTarget?.col ?? 1}
        submitting={renameSubmitting}
        onSubmit={(newName) => void handleExecuteRename(newName)}
        onClose={() => {
          if (!renameSubmitting) setRenameTarget(null);
        }}
      />

      <GitAccountsModal
        isOpen={gitAccountsModalOpen}
        workspaceName={workspace?.name ?? null}
        accounts={gitAccounts}
        onClose={() => setGitAccountsModalOpen(false)}
        onRefreshAccounts={refreshGitAccounts}
        onRefreshGit={refreshGit}
        onNotify={notify}
      />
    </div>
  );
}
export default App;
