import {
  Container,
  Database,
  Globe,
  MapPin,
  Maximize2,
  Minimize2,
  Play,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  X,
}

  from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { LspReferenceLocation } from "../../lib/lspClient";
import type { RunSessionInfo, ScratchpadVar } from "../../lib/types";
import { DatabasePanel } from "../db/DatabasePanel";
import { DockerPanel } from "../docker/DockerPanel";
import { HttpTesterPanel } from "../http/HttpTesterPanel";
import { ReferencesPanel } from "../lsp/ReferencesPanel";
import { type OutputChunk, RunErrorAlert } from "../runner/RunConsole";
import { type ScratchpadEntry, ScratchpadPanel } from "../scratchpad/ScratchpadPanel";
import { PtyTerminal } from "./PtyTerminal";

export type BottomDrawerTab =
  | "run"
  | "scratchpad"
  | "terminal"
  | "references"
  | "database"
  | "http"
  | "docker";

interface BottomDrawerProps {
  isOpen: boolean;
  activeTab: BottomDrawerTab;
  workspacePath: string | null;
  terminalRestartSignal: number;
  runSession: RunSessionInfo | null;
  runChunks: OutputChunk[];
  scratchpadEntries: ScratchpadEntry[];
  scratchpadVars: ScratchpadVar[];
  scratchpadExecuting: boolean;
  referencesLabel: string;
  referencesLocations: LspReferenceLocation[];
  referencesLoading: boolean;
  onSelectTab: (tab: BottomDrawerTab) => void;
  onNavigateReference: (loc: LspReferenceLocation) => void;
  onStopRun: () => void;
  onClearRun: () => void;
  onScratchpadExec: (code: string, label?: string) => Promise<void>;
  onScratchpadReset: () => void;
  onScratchpadClear: () => void;
  onClose: () => void;
  onNotify: (message: string, isError?: boolean) => void;
  onExplainRunError?: (errorText: string) => void;
}

export function BottomDrawer({
  isOpen,
  activeTab,
  workspacePath,
  terminalRestartSignal,
  runSession,
  runChunks,
  scratchpadEntries,
  scratchpadVars,
  scratchpadExecuting,
  referencesLabel,
  referencesLocations,
  referencesLoading,
  onSelectTab,
  onNavigateReference,
  onStopRun,
  onClearRun,
  onScratchpadExec,
  onScratchpadReset,
  onScratchpadClear,
  onClose,
  onNotify,
  onExplainRunError,
}: BottomDrawerProps) {
  const runBottomRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem("pyforge.bottomDrawerHeight"));
      return Number.isFinite(saved) && saved >= 140 ? saved : 256;
    } catch {
      return 256;
    }
  });
  const [maximized, setMaximized] = useState(false);
  const draggingRef = useRef(false);
  const dragStartYRef = useRef(0);
  const dragStartHeightRef = useRef(256);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      const delta = dragStartYRef.current - e.clientY;
      const maxH = Math.max(240, Math.floor(window.innerHeight * 0.78));
      const next = Math.min(maxH, Math.max(140, dragStartHeightRef.current + delta));
      setHeight(next);
    };
    const onMouseUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      try {
        window.localStorage.setItem("pyforge.bottomDrawerHeight", String(height));
      } catch {
        // ignore storage failures
      }
      window.dispatchEvent(new Event("resize"));
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [height]);

  useEffect(() => {
    if (isOpen && activeTab === "run") {
      runBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [runChunks.length, isOpen, activeTab]);

  const runStatusBadge = () => {
    if (!runSession) return null;
    if (runSession.status === "running") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/20 text-amber-300">
          Running
        </span>
      );
    }
    if (runSession.exit_code === 0) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-300">
          Exit 0
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-rose-500/20 text-rose-300">
        {runSession.status === "stopped" ? "Stopped" : `Exit ${runSession.exit_code ?? "err"}`}
      </span>
    );
  };

  return (
    <section
      style={
        isOpen
          ? { height: maximized ? "72vh" : `${height}px` }
          : undefined
      }
      className={`${isOpen ? "flex" : "hidden"
        } shrink-0 border-t border-[#252B3B] bg-[#11141B] flex-col`}
    >
      {/* Drag-to-resize handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        title="Drag up or down to resize panel"
        onMouseDown={(e) => {
          e.preventDefault();
          setMaximized(false);
          draggingRef.current = true;
          dragStartYRef.current = e.clientY;
          dragStartHeightRef.current = height;
          document.body.style.cursor = "row-resize";
          document.body.style.userSelect = "none";
        }}
        className="h-1.5 w-full cursor-row-resize bg-transparent hover:bg-amber-500/40 active:bg-amber-500/60 transition-colors shrink-0"
      />

      {/* Unified Bottom Drawer Tab Header */}
      <div className="h-9 px-2 border-b border-[#252B3B] bg-[#151821] flex items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => onSelectTab("run")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activeTab === "run"
              ? "bg-[#1F2533] text-amber-300 font-medium"
              : "text-[#8B95AB] hover:text-white hover:bg-[#1B202D]"
              }`}
          >
            <Play className="h-3 w-3" />
            Run Console
            {runSession && runStatusBadge()}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("scratchpad")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activeTab === "scratchpad"
              ? "bg-[#1F2533] text-amber-300 font-medium"
              : "text-[#8B95AB] hover:text-white hover:bg-[#1B202D]"
              }`}
          >
            <Sparkles className="h-3 w-3" />
            Scratchpad
            {scratchpadVars.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/15 text-amber-300">
                {scratchpadVars.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("terminal")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activeTab === "terminal"
              ? "bg-[#1F2533] text-amber-300 font-medium"
              : "text-[#8B95AB] hover:text-white hover:bg-[#1B202D]"
              }`}
          >
            <Terminal className="h-3 w-3" />
            Terminal
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("references")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activeTab === "references"
              ? "bg-[#1F2533] text-amber-300 font-medium"
              : "text-[#8B95AB] hover:text-white hover:bg-[#1B202D]"
              }`}
          >
            <MapPin className="h-3 w-3" />
            References
            {referencesLocations.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/15 text-amber-300">
                {referencesLocations.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("database")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activeTab === "database"
              ? "bg-[#1F2533] text-amber-300 font-medium"
              : "text-[#8B95AB] hover:text-white hover:bg-[#1B202D]"
              }`}
          >
            <Database className="h-3 w-3" />
            Database
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("http")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activeTab === "http"
              ? "bg-[#1F2533] text-amber-300 font-medium"
              : "text-[#8B95AB] hover:text-white hover:bg-[#1B202D]"
              }`}
          >
            <Globe className="h-3 w-3" />
            API Tester
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("docker")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activeTab === "docker"
              ? "bg-[#1F2533] text-amber-300 font-medium"
              : "text-[#8B95AB] hover:text-white hover:bg-[#1B202D]"
              }`}
          >
            <Container className="h-3 w-3" />
            Docker
          </button>

          {activeTab === "run" && runSession && (
            <span className="ml-2 text-[11px] text-[#7E8AA3] font-mono-code truncate hidden sm:inline">
              {runSession.target}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeTab === "run" && runSession?.status === "running" && (
            <button
              type="button"
              onClick={onStopRun}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </button>
          )}
          {activeTab === "run" && (
            <button
              type="button"
              title="Clear run output"
              onClick={onClearRun}
              className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            title={maximized ? "Restore panel height" : "Maximize panel"}
            onClick={() => {
              setMaximized((v) => !v);
              window.setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
            }}
            className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
          >
            {maximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title="Hide bottom panel"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Run Console Pane */}
      <div className={activeTab === "run" ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
        <RunErrorAlert
          session={runSession}
          chunks={runChunks}
          onExplainError={onExplainRunError}
        />
        <div className="flex-1 overflow-y-auto px-3 py-2 font-mono-code text-xs leading-5 whitespace-pre-wrap">
          {runChunks.length === 0 ? (
            <span className="text-[#5F6A82]">
              Click Run (or press Ctrl+Enter) on any Python file to stream live output here.
            </span>
          ) : (
            runChunks.map((chunk) => (
              <span
                key={chunk.id}
                className={
                  chunk.stream === "stderr"
                    ? "text-rose-400"
                    : chunk.stream === "system"
                      ? "text-amber-300/80"
                      : "text-[#DDE3F0]"
                }
              >
                {chunk.text}
              </span>
            ))
          )}
          <div ref={runBottomRef} />
        </div>
      </div>

      {/* Live Python Scratchpad Pane */}
      <div className={activeTab === "scratchpad" ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
        <ScratchpadPanel
          workspacePath={workspacePath}
          entries={scratchpadEntries}
          variables={scratchpadVars}
          executing={scratchpadExecuting}
          onExecute={onScratchpadExec}
          onResetKernel={onScratchpadReset}
          onClearEntries={onScratchpadClear}
        />
      </div>

      {/* Persistent xterm.js PTY Terminal Pane */}
      <div className={activeTab === "terminal" ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
        <PtyTerminal
          workspacePath={workspacePath}
          isVisible={isOpen && activeTab === "terminal"}
          restartSignal={terminalRestartSignal}
          onNotify={onNotify}
        />
      </div>

      {/* LSP Find All References Pane */}
      <div className={activeTab === "references" ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
        <ReferencesPanel
          label={referencesLabel}
          locations={referencesLocations}
          loading={referencesLoading}
          onNavigate={onNavigateReference}
        />
      </div>

      {/* SQLite Database Viewer Pane */}
      <div className={activeTab === "database" ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
        <DatabasePanel workspacePath={workspacePath} />
      </div>

      {/* Built-in HTTP API Tester Pane */}
      <div className={activeTab === "http" ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
        <HttpTesterPanel />
      </div>

      {/* Docker & Compose Panel */}
      <div className={activeTab === "docker" ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
        <DockerPanel onNotify={onNotify} />
      </div>
    </section>
  );
}
