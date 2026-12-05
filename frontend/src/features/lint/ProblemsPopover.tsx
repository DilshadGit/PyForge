import { AlertTriangle, CheckCircle2, Wand2, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { LintDiagnostic } from "../../lib/types";

interface ProblemsPopoverProps {
  diagnostics: LintDiagnostic[];
  isPythonFile: boolean;
  onJumpToDiagnostic: (line: number, col: number) => void;
  onFixAll?: () => void;
  fixing?: boolean;
}

export function ProblemsPopover({
  diagnostics,
  isPythonFile,
  onJumpToDiagnostic,
  onFixAll,
  fixing = false,
}: ProblemsPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const errorCount = diagnostics.filter((d) => d.severity === "error").length;
  const warnCount = diagnostics.length - errorCount;
  const fixableCount = diagnostics.filter((d) => d.fixable).length;

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  if (!isPythonFile) return null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#222838] text-[11px] transition-colors"
        title="Ruff diagnostics for active Python file"
      >
        {diagnostics.length === 0 ? (
          <>
            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            <span className="text-[#9AA5BE]">Ruff: 0</span>
          </>
        ) : (
          <>
            {errorCount > 0 && (
              <span className="flex items-center gap-1 text-rose-400 font-medium">
                <XCircle className="h-3 w-3" />
                {errorCount}
              </span>
            )}
            {warnCount > 0 && (
              <span className="flex items-center gap-1 text-amber-400 font-medium">
                <AlertTriangle className="h-3 w-3" />
                {warnCount}
              </span>
            )}
          </>
        )}
      </button>

      {open && (
        <div className="absolute bottom-8 left-0 z-50 w-96 rounded-lg border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden">
          <div className="px-3 py-2 border-b border-[#252B3B] flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              Ruff Problems
            </span>
            <div className="flex items-center gap-2">
              {onFixAll && fixableCount > 0 && (
                <button
                  type="button"
                  disabled={fixing}
                  onClick={() => onFixAll()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 disabled:opacity-50 text-[10px] font-medium transition-colors"
                  title="Apply safe Ruff auto-fixes to this file"
                >
                  <Wand2 className="h-3 w-3" />
                  {fixing ? "Fixing..." : `Fix All (${fixableCount})`}
                </button>
              )}
              <span className="text-[11px] text-[#6F7B94]">{diagnostics.length} total</span>
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {diagnostics.length === 0 ? (
              <div className="px-3 py-3 text-xs text-emerald-300/80">
                No Ruff lint issues in this file.
              </div>
            ) : (
              diagnostics.map((d, idx) => (
                <button
                  key={`${d.code}:${d.line}:${d.col}:${idx}`}
                  type="button"
                  onClick={() => {
                    onJumpToDiagnostic(d.line, d.col);
                    setOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-[#1E2432] flex items-start justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.2 rounded font-mono-code text-[10px] font-semibold ${
                          d.severity === "error"
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {d.code}
                      </span>
                      <span className="text-xs text-[#E6E9F0] truncate">{d.message}</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-code text-[#6F7B94] shrink-0">
                    {d.line}:{d.col}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
