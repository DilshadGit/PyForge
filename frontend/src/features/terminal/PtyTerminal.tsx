import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { Cpu, RotateCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildWsUrl, pyforgeApi } from "../../lib/api";
import type { TerminalSessionInfo, TerminalStreamEvent } from "../../lib/types";

interface PtyTerminalProps {
  workspacePath: string | null;
  isVisible: boolean;
  restartSignal: number;
  onNotify: (message: string, isError?: boolean) => void;
}

const MINIMAL_FORGE_XTERM_THEME = {
  background: "#0F1115",
  foreground: "#E6E9F0",
  cursor: "#F59E0B",
  cursorAccent: "#0F1115",
  selectionBackground: "rgba(245, 158, 11, 0.28)",
  black: "#151821",
  red: "#F87171",
  green: "#34D399",
  yellow: "#FBBF24",
  blue: "#60A5FA",
  magenta: "#C084FC",
  cyan: "#22D3EE",
  white: "#E6E9F0",
  brightBlack: "#64708A",
  brightRed: "#FCA5A5",
  brightGreen: "#6EE7B7",
  brightYellow: "#FDE68A",
  brightBlue: "#93C5FD",
  brightMagenta: "#D8B4FE",
  brightCyan: "#67E8F9",
  brightWhite: "#FFFFFF",
};

function shortName(fullPath: string): string {
  const parts = fullPath.split("/");
  return parts[parts.length - 1] || fullPath;
}

export function PtyTerminal({
  workspacePath,
  isVisible,
  restartSignal,
  onNotify,
}: PtyTerminalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const sessionIdRef = useRef<string | null>(null);

  const [session, setSession] = useState<TerminalSessionInfo | null>(null);
  const [starting, setStarting] = useState(false);

  const cleanupConnection = useCallback((closeRemote = false) => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      ws.onclose = null;
      ws.onmessage = null;
      ws.close();
    }
    const existingId = sessionIdRef.current;
    sessionIdRef.current = null;
    if (closeRemote && existingId) {
      void pyforgeApi.closeTerminal(existingId).catch(() => {});
    }
  }, []);

  const launchShell = useCallback(async () => {
    if (!workspacePath || !termRef.current || !fitRef.current) return;

    cleanupConnection(true);
    setStarting(true);
    termRef.current.reset();

    try {
      fitRef.current.fit();
      const cols = Math.max(40, termRef.current.cols || 100);
      const rows = Math.max(8, termRef.current.rows || 20);
      const started = await pyforgeApi.startTerminal(cols, rows);
      sessionIdRef.current = started.term_id;
      setSession(started);

      const ws = new WebSocket(buildWsUrl(`/ws/terminal/${started.term_id}`));
      wsRef.current = ws;

      ws.onopen = () => {
        if (fitRef.current && termRef.current) {
          fitRef.current.fit();
          ws.send(
            JSON.stringify({
              type: "resize",
              cols: termRef.current.cols,
              rows: termRef.current.rows,
            }),
          );
        }
        termRef.current?.focus();
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data as string) as TerminalStreamEvent;
          if (payload.type === "output") {
            termRef.current?.write(payload.data);
          } else if (payload.type === "exit") {
            setSession((prev) =>
              prev
                ? { ...prev, status: "exited", exit_code: payload.exit_code }
                : prev,
            );
            termRef.current?.writeln(
              `\r\n\x1b[33m[Shell exited with code ${payload.exit_code ?? 0} — click Restart to open a new session]\x1b[0m`,
            );
          }
        } catch {
          // Ignore malformed packets
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
      };
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to start terminal", true);
    } finally {
      setStarting(false);
    }
  }, [workspacePath, cleanupConnection, onNotify]);

  // Mount xterm.js instance once
  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: "bar",
      fontFamily:
        '"JetBrains Mono", "Fira Code", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 13,
      lineHeight: 1.35,
      scrollback: 5000,
      theme: MINIMAL_FORGE_XTERM_THEME,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(host);

    termRef.current = term;
    fitRef.current = fitAddon;

    const dataSub = term.onData((data) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "input", data }));
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current || containerRef.current.offsetWidth === 0) return;
      try {
        fitAddon.fit();
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "resize",
              cols: term.cols,
              rows: term.rows,
            }),
          );
        }
      } catch {
        // Ignore resize before layout settles
      }
    });
    resizeObserver.observe(host);

    return () => {
      dataSub.dispose();
      resizeObserver.disconnect();
      cleanupConnection(true);
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, [cleanupConnection]);

  // Auto-launch shell when workspace is open and terminal becomes visible
  useEffect(() => {
    if (!workspacePath) {
      cleanupConnection(true);
      setSession(null);
      return;
    }
    if (isVisible && !sessionIdRef.current && !starting) {
      void launchShell();
    }
  }, [workspacePath, isVisible, starting, launchShell, cleanupConnection]);

  // Restart shell when workspace changes or user requests explicit restart
  useEffect(() => {
    if (restartSignal === 0 || !workspacePath) return;
    void launchShell();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restartSignal, workspacePath]);

  // Refit & focus when switching back to the Terminal tab
  useEffect(() => {
    if (!isVisible || !fitRef.current || !termRef.current) return;
    const timer = window.setTimeout(() => {
      try {
        fitRef.current?.fit();
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN && termRef.current) {
          ws.send(
            JSON.stringify({
              type: "resize",
              cols: termRef.current.cols,
              rows: termRef.current.rows,
            }),
          );
        }
        termRef.current?.focus();
      } catch {
        // Ignore fit error when container is hidden
      }
    }, 30);
    return () => window.clearTimeout(timer);
  }, [isVisible]);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0F1115]">
      <div className="h-7 px-3 border-b border-[#1E2432] bg-[#12151D] flex items-center justify-between text-[11px] text-[#8B95AB] select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono-code text-[#D5DCEB]">
            {session ? shortName(session.shell) : "shell"}
          </span>
          {session?.status === "running" && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-500/15 text-emerald-300">
              Live
            </span>
          )}
          {session?.status === "exited" && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/15 text-amber-300">
              Exited {session.exit_code ?? 0}
            </span>
          )}
          {session?.virtual_env && (
            <span
              className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-300 text-[10px] font-mono-code truncate"
              title={`Inherited VIRTUAL_ENV=${session.virtual_env}`}
            >
              <Cpu className="h-2.5 w-2.5" />
              {shortName(session.virtual_env)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!workspacePath || starting}
            title="Restart shell (inherits active Python env)"
            onClick={() => void launchShell()}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[#222838] text-[#9AA5BE] hover:text-amber-300 disabled:opacity-40"
          >
            <RotateCw className={`h-3 w-3 ${starting ? "animate-spin" : ""}`} />
            Restart
          </button>
          <button
            type="button"
            title="Clear terminal buffer"
            onClick={() => termRef.current?.clear()}
            className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {!workspacePath && (
        <div className="flex-1 flex items-center justify-center text-xs text-[#6F7B94]">
          Open a project folder to launch an integrated PTY terminal.
        </div>
      )}
      <div
        ref={containerRef}
        className={workspacePath ? "flex-1 min-h-0 px-2 py-1.5 overflow-hidden" : "hidden"}
        onClick={() => termRef.current?.focus()}
      />
    </div>
  );
}
