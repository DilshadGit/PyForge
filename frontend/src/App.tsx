import {
  Flame,
  FlaskConical,
  FolderOpen,
  Play,
  Save,
  Terminal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CodeEditor } from "./editor/CodeEditor";
import { EnvRibbon } from "./features/env-ribbon/EnvRibbon";
import { FileExplorer } from "./features/explorer/FileExplorer";
import { type OutputChunk, RunConsole } from "./features/runner/RunConsole";
import { WorkspaceModal } from "./features/workspace/WorkspaceModal";
import { buildWsUrl, pyforgeApi } from "./lib/api";
import type {
  JsonRpcNotification,
  PythonEnvInfo,
  RecentWorkspace,
  RunMode,
  RunSessionInfo,
  RunStreamEvent,
  WorkspaceInfo,
} from "./lib/types";

interface OpenTab {
  path: string;
  name: string;
  content: string;
  savedContent: string;
  mtime: number;
}

function basename(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

function languageLabel(path: string | null): string {
  if (!path) return "Plain Text";
  const lower = path.toLowerCase();
  if (lower.endsWith(".py") || lower.endsWith(".pyi")) return "Python";
  if (lower.endsWith(".json")) return "JSON";
  if (lower.endsWith(".md")) return "Markdown";
  if (lower.endsWith(".toml")) return "TOML";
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
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [runSession, setRunSession] = useState<RunSessionInfo | null>(null);
  const [outputChunks, setOutputChunks] = useState<OutputChunk[]>([]);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(null);

  const runWsRef = useRef<WebSocket | null>(null);
  const chunkCounterRef = useRef(0);

  const notify = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeTab = tabs.find((t) => t.path === activePath) ?? null;
  const activeTabDirty = activeTab ? activeTab.content !== activeTab.savedContent : false;

  const refreshMetadata = useCallback(async () => {
    try {
      const [health, current, recentList, envList] = await Promise.all([
        pyforgeApi.health(),
        pyforgeApi.currentWorkspace(),
        pyforgeApi.recentWorkspaces(),
        pyforgeApi.listEnvs(),
      ]);
      setBackendOnline(true);
      setBackendVersion(health.version);
      setWorkspace(current);
      setRecent(recentList);
      setEnvs(envList);
    } catch {
      setBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    void refreshMetadata();
  }, [refreshMetadata]);

  useEffect(() => {
    if (!backendOnline) return;
    const ws = new WebSocket(buildWsUrl("/ws/events"));
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as JsonRpcNotification;
        if (msg.method === "fs.changed" || msg.method === "workspace.opened") {
          setRefreshSignal((n) => n + 1);
        }
      } catch {
        // Ignore malformed messages
      }
    };
    return () => ws.close();
  }, [backendOnline]);

  useEffect(() => {
    return () => {
      runWsRef.current?.close();
    };
  }, []);

  const handleOpenWorkspace = async (path: string) => {
    try {
      const opened = await pyforgeApi.openWorkspace(path);
      setWorkspace(opened);
      setTabs([]);
      setActivePath(null);
      setRefreshSignal((n) => n + 1);
      const [recentList, envList] = await Promise.all([
        pyforgeApi.recentWorkspaces(),
        pyforgeApi.listEnvs(),
      ]);
      setRecent(recentList);
      setEnvs(envList);
      notify(`Opened workspace '${opened.name}'`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not open workspace", true);
      throw err;
    }
  };

  const handleOpenFile = async (path: string) => {
    const existing = tabs.find((t) => t.path === path);
    if (existing) {
      setActivePath(path);
      return;
    }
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
      setActivePath(file.path);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not read file", true);
    }
  };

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
      return next;
    });
  };

  const handleContentChange = (nextContent: string) => {
    if (!activePath) return;
    setTabs((prev) =>
      prev.map((tab) => (tab.path === activePath ? { ...tab, content: nextContent } : tab)),
    );
  };

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!activeTab) return false;
    try {
      const saved = await pyforgeApi.writeFile(activeTab.path, activeTab.content, activeTab.mtime);
      setTabs((prev) =>
        prev.map((tab) =>
          tab.path === activeTab.path
            ? { ...tab, savedContent: activeTab.content, mtime: saved.mtime }
            : tab,
        ),
      );
      notify(`Saved ${activeTab.name}`);
      return true;
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save file", true);
      return false;
    }
  }, [activeTab, notify]);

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

  const appendChunk = (stream: OutputChunk["stream"], text: string) => {
    chunkCounterRef.current += 1;
    const id = chunkCounterRef.current;
    setOutputChunks((prev) => [...prev, { id, stream, text }]);
  };

  const handleRun = async (mode: RunMode, target: string) => {
    if (!workspace) {
      notify("Open a workspace first", true);
      return;
    }
    if (activeTab && activeTab.path === target && activeTab.content !== activeTab.savedContent) {
      const ok = await handleSave();
      if (!ok) return;
    }

    runWsRef.current?.close();
    setConsoleOpen(true);
    setOutputChunks([]);

    try {
      const session = await pyforgeApi.startRun(mode, target);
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
  };

  const handleStopRun = async () => {
    if (!runSession) return;
    try {
      const stopped = await pyforgeApi.stopRun(runSession.run_id);
      setRunSession(stopped);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not stop run", true);
    }
  };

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

          <button
            type="button"
            onClick={() => setWorkspaceModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-[#1C202C] border border-[#2B3347] hover:border-amber-500/60 text-[#D5DCEB] transition-colors max-w-xs truncate"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{workspace ? workspace.name : "Open Folder..."}</span>
          </button>
        </div>

        {/* Center Adaptive Mode Switcher */}
        <div className="hidden md:flex items-center rounded-md bg-[#0F1115] p-0.5 border border-[#252B3B] text-xs">
          <button
            type="button"
            onClick={() => setConsoleOpen(false)}
            className={`px-3 py-1 rounded transition-colors ${
              !consoleOpen ? "bg-[#1F2533] text-amber-300 font-medium" : "text-[#8B95AB] hover:text-white"
            }`}
          >
            Code
          </button>
          <button
            type="button"
            onClick={() => setConsoleOpen(true)}
            className={`px-3 py-1 rounded transition-colors flex items-center gap-1 ${
              consoleOpen ? "bg-[#1F2533] text-amber-300 font-medium" : "text-[#8B95AB] hover:text-white"
            }`}
          >
            <Terminal className="h-3 w-3" />
            Run
          </button>
        </div>

        {/* Right Quick Actions */}
        <div className="flex items-center gap-2">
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
            disabled={!activeTab || !activeTab.path.endsWith(".py")}
            onClick={() => activeTab && void handleRun("file", activeTab.path)}
            title="Run active Python file (Ctrl+Enter)"
            className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-amber-500 text-[#0F1115] hover:bg-amber-400 disabled:opacity-40 transition-colors"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run
          </button>
        </div>
      </header>

      {/* Main Workbench */}
      <div className="flex-1 flex min-h-0">
        <FileExplorer
          workspaceName={workspace?.name ?? null}
          activeFilePath={activePath}
          refreshSignal={refreshSignal}
          onOpenFile={(path) => void handleOpenFile(path)}
          onNotify={notify}
        />

        <main className="flex-1 flex flex-col min-w-0 bg-[#0F1115]">
          {/* Editor Tabs */}
          {tabs.length > 0 && (
            <div className="h-9 shrink-0 border-b border-[#252B3B] bg-[#13161E] flex items-center overflow-x-auto">
              {tabs.map((tab) => {
                const isActive = tab.path === activePath;
                const isDirty = tab.content !== tab.savedContent;
                return (
                  <div
                    key={tab.path}
                    onClick={() => setActivePath(tab.path)}
                    className={`group h-full px-3 flex items-center gap-2 border-r border-[#252B3B] text-xs cursor-pointer select-none shrink-0 ${
                      isActive
                        ? "bg-[#0F1115] text-white border-t-2 border-t-amber-400"
                        : "text-[#8B95AB] hover:bg-[#191E2A] hover:text-[#D5DCEB]"
                    }`}
                  >
                    <span className="truncate max-w-44">{tab.name}</span>
                    {isDirty && (
                      <span
                        title="Unsaved changes"
                        className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0"
                      />
                    )}
                    <button
                      type="button"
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
          )}

          {/* Code Canvas or Minimal Forge Welcome */}
          <div className="flex-1 min-h-0 relative">
            {activeTab ? (
              <CodeEditor
                filePath={activeTab.path}
                value={activeTab.content}
                onChange={handleContentChange}
                onSave={() => void handleSave()}
                onRun={() => {
                  if (activeTab.path.endsWith(".py")) {
                    void handleRun("file", activeTab.path);
                  }
                }}
                onCursorChange={(line, col) => setCursor({ line, col })}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center select-none">
                <div className="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mb-4">
                  <Flame className="h-7 w-7 text-amber-400" />
                </div>
                <h1 className="text-xl font-semibold tracking-tight text-white">PyForge</h1>
                <p className="mt-1.5 text-xs text-[#8B95AB] max-w-sm leading-relaxed">
                  A Python-first workbench built for fast editing, effortless virtual environments,
                  and instant execution.
                </p>

                <div className="mt-6 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setWorkspaceModalOpen(true)}
                    className="px-4 py-2 rounded-md bg-amber-500 text-[#0F1115] text-xs font-semibold hover:bg-amber-400 transition-colors"
                  >
                    Open Project Folder
                  </button>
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

          {consoleOpen && (
            <RunConsole
              session={runSession}
              chunks={outputChunks}
              onStop={() => void handleStopRun()}
              onClear={() => setOutputChunks([])}
              onClose={() => setConsoleOpen(false)}
            />
          )}
        </main>
      </div>

      {/* Bottom Status Bar with Smart Python Environment Ribbon */}
      <footer className="h-7 shrink-0 border-t border-[#252B3B] bg-[#151821] px-2.5 flex items-center justify-between text-[11px] text-[#8B95AB] select-none">
        <div className="flex items-center gap-3">
          <EnvRibbon envs={envs} onSelectEnv={(exe) => void handleSelectEnv(exe)} />
          <span className="h-3 w-px bg-[#252B3B]" />
          <span className="flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendOnline ? "bg-emerald-400" : backendOnline === false ? "bg-rose-400" : "bg-amber-400"
              }`}
            />
            {backendOnline ? `Engine v${backendVersion}` : backendOnline === false ? "Engine Offline" : "Connecting..."}
          </span>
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
          <span className="hidden sm:inline text-[#5F6A82]">Ctrl+S Save · Ctrl+Enter Run</span>
        </div>
      </footer>

      <WorkspaceModal
        isOpen={workspaceModalOpen}
        recent={recent}
        currentPath={workspace?.path ?? null}
        onClose={() => setWorkspaceModalOpen(false)}
        onOpenPath={handleOpenWorkspace}
      />
    </div>
  );
}
export default App;
