import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  FlaskConical,
  MinusCircle,
  PieChart,
  Play,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { PytestCoverageResponse, PytestRunResponse, PytestTestCase } from "../../lib/types";

interface TestExplorerPanelProps {
  workspaceOpen: boolean;
  tests: PytestTestCase[];
  lastRun: PytestRunResponse | null;
  coverage?: PytestCoverageResponse | null;
  coverageRunning?: boolean;
  discovering: boolean;
  running: boolean;
  available: boolean;
  error: string | null;
  onDiscover: () => void;
  onRunTests: (nodeIds: string[]) => void;
  onRunCoverage?: () => void;
  onJumpToLocation: (file: string, line?: number) => void;
}

export function TestExplorerPanel({
  workspaceOpen,
  tests,
  lastRun,
  coverage = null,
  coverageRunning = false,
  discovering,
  running,
  available,
  error,
  onDiscover,
  onRunTests,
  onRunCoverage,
  onJumpToLocation,
}: TestExplorerPanelProps) {
  const [collapsedFiles, setCollapsedFiles] = useState<Record<string, boolean>>({});

  const grouped = useMemo(() => {
    const map = new Map<string, PytestTestCase[]>();
    for (const tc of tests) {
      const list = map.get(tc.file) ?? [];
      list.push(tc);
      map.set(tc.file, list);
    }
    return Array.from(map.entries());
  }, [tests]);

  const toggleFile = (file: string) => {
    setCollapsedFiles((prev) => ({ ...prev, [file]: !prev[file] }));
  };

  const renderOutcomeIcon = (outcome: PytestTestCase["outcome"]) => {
    if (outcome === "passed") {
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />;
    }
    if (outcome === "failed" || outcome === "error") {
      return <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />;
    }
    if (outcome === "skipped") {
      return <MinusCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />;
    }
    return <Circle className="h-3.5 w-3.5 text-[#5F6A82] shrink-0" />;
  };

  return (
    <div className="flex flex-col h-full">
      <div className="h-9 px-3 border-b border-[#252B3B] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#9AA5BE] uppercase">
          <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
          <span>Tests</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Discover pytest tests"
            disabled={!workspaceOpen || discovering || running}
            onClick={onDiscover}
            className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${discovering ? "animate-spin" : ""}`} />
          </button>
          {onRunCoverage && (
            <button
              type="button"
              title="Run pytest line coverage"
              disabled={!workspaceOpen || running || coverageRunning || tests.length === 0}
              onClick={onRunCoverage}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#2B3347] bg-[#1C202C] text-[10px] text-emerald-300 hover:border-emerald-500/50 disabled:opacity-40"
            >
              <PieChart className="h-3 w-3" />
              {coverageRunning ? "Cov..." : "Cov"}
            </button>
          )}
          <button
            type="button"
            title="Run all pytest tests"
            disabled={!workspaceOpen || running || tests.length === 0}
            onClick={() => onRunTests([])}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[11px] font-medium text-amber-300 hover:bg-amber-500/30 disabled:opacity-40"
          >
            <Play className="h-3 w-3 fill-current" />
            {running ? "Running" : "Run All"}
          </button>
        </div>
      </div>

      {lastRun && (
        <div className="px-3 py-1.5 border-b border-[#252B3B] bg-[#121620] flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2">
            <span className="text-emerald-300 font-medium">{lastRun.passed} passed</span>
            {lastRun.failed + lastRun.errors > 0 && (
              <span className="text-rose-300 font-medium">
                {lastRun.failed + lastRun.errors} failed
              </span>
            )}
            {lastRun.skipped > 0 && (
              <span className="text-amber-300">{lastRun.skipped} skipped</span>
            )}
          </div>
          <span className="text-[#6F7B94] font-mono-code">{lastRun.duration_ms.toFixed(0)}ms</span>
        </div>
      )}

      {coverage && coverage.ok && (
        <div className="px-3 py-2 border-b border-[#252B3B] bg-[#10141D] space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-emerald-300">
              Coverage: {coverage.overall_percent}%
            </span>
            <span className="text-[10px] text-[#6F7B94]">{coverage.files.length} file(s)</span>
          </div>
          {coverage.files.length > 0 && (
            <div className="max-h-28 overflow-y-auto space-y-1">
              {coverage.files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => onJumpToLocation(f.path, f.missing_lines[0] ?? 1)}
                  className="w-full text-left hover:bg-[#191F2E] rounded px-1.5 py-0.5 flex items-center justify-between gap-2"
                  title={
                    f.missing_lines.length > 0
                      ? `Missing lines: ${f.missing_lines.slice(0, 12).join(", ")}`
                      : "100% covered"
                  }
                >
                  <span className="font-mono-code text-[#D5DCEB] truncate">{f.path}</span>
                  <span
                    className={`font-mono-code shrink-0 ${
                      f.percent >= 80
                        ? "text-emerald-300"
                        : f.percent >= 50
                          ? "text-amber-300"
                          : "text-rose-300"
                    }`}
                  >
                    {f.percent}%
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 text-xs">
        {!workspaceOpen ? (
          <div className="px-2 py-4 text-[#6F7B94]">Open a workspace to discover pytest tests.</div>
        ) : !available ? (
          <div className="px-2 py-4 text-rose-300">
            {error || "pytest is not installed in the active Python environment."}
          </div>
        ) : error ? (
          <div className="px-2 py-3 text-rose-300 break-words">{error}</div>
        ) : tests.length === 0 ? (
          <div className="px-2 py-4 text-[#6F7B94]">
            {discovering
              ? "Discovering pytest tests..."
              : "No pytest tests discovered. Click refresh to scan."}
          </div>
        ) : (
          grouped.map(([file, items]) => {
            const isCollapsed = Boolean(collapsedFiles[file]);
            return (
              <div key={file} className="rounded-lg border border-[#1E2432] bg-[#11141B]">
                <div className="px-2 py-1.5 flex items-center justify-between gap-1 hover:bg-[#191E2B] rounded-t-lg">
                  <button
                    type="button"
                    onClick={() => toggleFile(file)}
                    className="flex items-center gap-1 min-w-0 flex-1 text-left text-[#D6DCE8] font-medium"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#6F7B94]" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#6F7B94]" />
                    )}
                    <span className="truncate font-mono-code text-[11px]">{file}</span>
                    <span className="text-[10px] text-[#6F7B94] shrink-0">({items.length})</span>
                  </button>
                  <button
                    type="button"
                    title={`Run tests in ${file}`}
                    disabled={running}
                    onClick={() => onRunTests([file])}
                    className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-amber-300 disabled:opacity-40 shrink-0"
                  >
                    <Play className="h-3 w-3" />
                  </button>
                </div>

                {!isCollapsed && (
                  <div className="border-t border-[#1E2432] divide-y divide-[#1A1F2B]">
                    {items.map((tc) => {
                      const jumpFile = tc.traceback_file || tc.file;
                      const jumpLine = tc.traceback_line ?? tc.line ?? 1;
                      return (
                        <div key={tc.node_id} className="px-2 py-1.5 hover:bg-[#171B26]">
                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() => onJumpToLocation(jumpFile, jumpLine)}
                              className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                              title={
                                tc.traceback_file
                                  ? `Jump to failure: ${tc.traceback_file}:${jumpLine}`
                                  : `Open ${tc.file}:${jumpLine}`
                              }
                            >
                              {renderOutcomeIcon(tc.outcome)}
                              <span className="truncate font-mono-code text-[11px] text-[#E6E9F0]">
                                {tc.name}
                              </span>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {tc.duration_ms !== null && (
                                <span className="text-[10px] font-mono-code text-[#6F7B94]">
                                  {tc.duration_ms.toFixed(0)}ms
                                </span>
                              )}
                              <button
                                type="button"
                                title={`Run ${tc.name}`}
                                disabled={running}
                                onClick={() => onRunTests([tc.node_id])}
                                className="p-0.5 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-amber-300 disabled:opacity-40"
                              >
                                <Play className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          {tc.message && (tc.outcome === "failed" || tc.outcome === "error") && (
                            <button
                              type="button"
                              onClick={() => onJumpToLocation(jumpFile, jumpLine)}
                              className="mt-1 w-full text-left rounded bg-rose-500/10 border border-rose-500/20 px-1.5 py-1 text-[10px] font-mono-code text-rose-300 hover:bg-rose-500/15 truncate"
                            >
                              {tc.traceback_file && tc.traceback_line
                                ? `${tc.traceback_file}:${tc.traceback_line} — `
                                : ""}
                              {tc.message}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
