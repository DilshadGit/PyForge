import { AlertTriangle, Sparkles, Square, Terminal, Trash2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { RunSessionInfo } from "../../lib/types";

export interface OutputChunk {
  id: number;
  stream: "stdout" | "stderr" | "system";
  text: string;
}

export function extractRunErrorSummary(chunks: OutputChunk[]): {
  headline: string;
  missingModule: string | null;
} {
  const stderrText = chunks
    .filter((c) => c.stream === "stderr")
    .map((c) => c.text)
    .join("");
  const lines = stderrText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const headline =
    [...lines].reverse().find((line) => /Error:|Exception:/.test(line)) ??
    lines[lines.length - 1] ??
    "Process exited with a non-zero status.";
  const modMatch = /ModuleNotFoundError:\s+No module named ['"]([^'"]+)['"]/.exec(stderrText);
  return {
    headline,
    missingModule: modMatch?.[1] ?? null,
  };
}

export function RunErrorAlert({
  session,
  chunks,
  onOpenPackages,
  onExplainError,
}: {
  session: RunSessionInfo | null;
  chunks: OutputChunk[];
  onOpenPackages?: () => void;
  onExplainError?: (errorText: string) => void;
}) {
  if (!session || session.status === "running" || session.status === "stopped") {
    return null;
  }
  if (session.exit_code === null || session.exit_code === 0) {
    return null;
  }
  const { headline, missingModule } = extractRunErrorSummary(chunks);
  const fullStderr = chunks
    .filter((c) => c.stream === "stderr")
    .map((c) => c.text)
    .join("")
    .trim();
  return (
    <div
      role="alert"
      className="mx-3 mt-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs flex items-start justify-between gap-3"
    >
      <div className="flex items-start gap-2 min-w-0">
        <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="font-semibold text-rose-300">
            Run failed (Exit {session.exit_code})
          </div>
          <div className="font-mono-code text-[11px] text-rose-200/90 truncate">{headline}</div>
          {missingModule && (
            <div className="text-[11px] text-amber-300/90 mt-0.5">
              Missing Python package: <code>{missingModule}</code>
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {missingModule && onOpenPackages && (
          <button
            type="button"
            onClick={onOpenPackages}
            className="px-2 py-1 rounded border border-amber-500/40 bg-amber-500/15 text-[11px] text-amber-300 hover:bg-amber-500/25"
          >
            Open Packages
          </button>
        )}
        {onExplainError && (
          <button
            type="button"
            onClick={() => onExplainError(fullStderr || headline)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-500/40 bg-sky-500/15 text-[11px] text-sky-300 hover:bg-sky-500/25"
          >
            <Sparkles className="h-3 w-3" />
            Explain (AI)
          </button>
        )}
      </div>
    </div>
  );
}

interface RunConsoleProps {
  session: RunSessionInfo | null;
  chunks: OutputChunk[];
  onStop: () => void;
  onClear: () => void;
  onClose: () => void;
}

export function RunConsole({ session, chunks, onStop, onClear, onClose }: RunConsoleProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chunks.length]);

  const statusBadge = () => {
    if (!session) return null;
    if (session.status === "running") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/20 text-amber-300">
          Running
        </span>
      );
    }
    if (session.exit_code === 0) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-300">
          Exit 0
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-rose-500/20 text-rose-300">
        {session.status === "stopped" ? "Stopped" : `Exit ${session.exit_code ?? "err"}`}
      </span>
    );
  };

  return (
    <section className="h-56 shrink-0 border-t border-[#252B3B] bg-[#11141B] flex flex-col">
      <div className="h-9 px-3 border-b border-[#252B3B] bg-[#151821] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-[#E6E9F0]">Run Console</span>
          {session && (
            <span className="text-[11px] text-[#7E8AA3] font-mono-code truncate">
              {session.target}
            </span>
          )}
          {statusBadge()}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {session?.status === "running" && (
            <button
              type="button"
              onClick={onStop}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </button>
          )}
          <button
            type="button"
            title="Clear output"
            onClick={onClear}
            className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Hide console"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <RunErrorAlert session={session} chunks={chunks} />

      <div className="flex-1 overflow-y-auto px-3 py-2 font-mono-code text-xs leading-5 whitespace-pre-wrap">
        {chunks.length === 0 ? (
          <span className="text-[#5F6A82]">
            Click Run (or press Ctrl+Enter) on any Python file to stream live output here.
          </span>
        ) : (
          chunks.map((chunk) => (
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
        <div ref={bottomRef} />
      </div>
    </section>
  );
}
