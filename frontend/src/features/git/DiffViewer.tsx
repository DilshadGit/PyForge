import { FileCode2, GitCompare, Minus, Plus, X } from "lucide-react";
import type { GitDiffResponse } from "../../lib/types";

interface DiffViewerProps {
  diffData: GitDiffResponse;
  onStageToggle: (path: string, staged: boolean) => void;
  onStageHunk?: (patch: string, reverse: boolean) => void;
  onOpenFile: (path: string) => void;
  onClose: () => void;
}

interface ParsedDiffLine {
  kind: "meta" | "hunk" | "add" | "del" | "ctx";
  oldLine: number | null;
  newLine: number | null;
  text: string;
  hunkPatch?: string;
}

function parseUnifiedDiff(raw: string): ParsedDiffLine[] {
  const rawLines = raw.split("\n");
  const headerLines: string[] = [];
  const hunkIndices: number[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (line.startsWith("@@")) {
      hunkIndices.push(i);
    } else if (hunkIndices.length === 0) {
      if (
        line.startsWith("diff --git") ||
        line.startsWith("index ") ||
        line.startsWith("--- ") ||
        line.startsWith("+++ ") ||
        line.startsWith("new file") ||
        line.startsWith("deleted file")
      ) {
        headerLines.push(line);
      }
    }
  }

  const hunkPatchByStart = new Map<number, string>();
  for (let h = 0; h < hunkIndices.length; h += 1) {
    const start = hunkIndices[h];
    const end = h + 1 < hunkIndices.length ? hunkIndices[h + 1] : rawLines.length;
    const body = rawLines.slice(start, end);
    while (body.length > 0 && body[body.length - 1] === "") {
      body.pop();
    }
    if (headerLines.length > 0 && body.length > 0) {
      hunkPatchByStart.set(start, [...headerLines, ...body].join("\n") + "\n");
    }
  }

  const result: ParsedDiffLine[] = [];
  let oldNum = 0;
  let newNum = 0;

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (
      line.startsWith("diff --git") ||
      line.startsWith("index ") ||
      line.startsWith("--- ") ||
      line.startsWith("+++ ") ||
      line.startsWith("new file") ||
      line.startsWith("deleted file")
    ) {
      result.push({ kind: "meta", oldLine: null, newLine: null, text: line });
      continue;
    }

    if (line.startsWith("@@")) {
      const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (match) {
        oldNum = Number.parseInt(match[1], 10);
        newNum = Number.parseInt(match[2], 10);
      }
      result.push({
        kind: "hunk",
        oldLine: null,
        newLine: null,
        text: line,
        hunkPatch: hunkPatchByStart.get(i),
      });
      continue;
    }

    if (line.startsWith("+")) {
      result.push({ kind: "add", oldLine: null, newLine: newNum, text: line });
      newNum += 1;
    } else if (line.startsWith("-")) {
      result.push({ kind: "del", oldLine: oldNum, newLine: null, text: line });
      oldNum += 1;
    } else if (line.length > 0 || result.length > 0) {
      result.push({ kind: "ctx", oldLine: oldNum || null, newLine: newNum || null, text: line });
      if (oldNum) oldNum += 1;
      if (newNum) newNum += 1;
    }
  }
  return result;
}

export function DiffViewer({
  diffData,
  onStageToggle,
  onStageHunk,
  onOpenFile,
  onClose,
}: DiffViewerProps) {
  const lines = parseUnifiedDiff(diffData.diff);

  return (
    <div className="h-full w-full flex flex-col bg-[#0F1115] overflow-hidden">
      <div className="h-10 px-3 border-b border-[#252B3B] bg-[#141822] flex items-center justify-between gap-3 shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <GitCompare className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="text-xs font-mono-code font-medium text-[#E6E9F0] truncate">
            {diffData.path}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
              diffData.staged
                ? "bg-emerald-500/20 text-emerald-300"
                : diffData.is_untracked
                  ? "bg-sky-500/20 text-sky-300"
                  : "bg-amber-500/20 text-amber-300"
            }`}
          >
            {diffData.staged ? "Staged Diff" : diffData.is_untracked ? "Untracked" : "Working Tree"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onStageToggle(diffData.path, diffData.staged)}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-xs border border-[#2B3347] bg-[#1C202C] hover:border-amber-500/50 text-[#D5DCEB]"
          >
            {diffData.staged ? (
              <>
                <Minus className="h-3 w-3 text-amber-400" />
                Unstage
              </>
            ) : (
              <>
                <Plus className="h-3 w-3 text-emerald-400" />
                Stage
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onOpenFile(diffData.path)}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-xs border border-[#2B3347] bg-[#1C202C] hover:border-amber-500/50 text-[#D5DCEB]"
          >
            <FileCode2 className="h-3 w-3 text-amber-400" />
            Open File
          </button>
          <button
            type="button"
            title="Close Diff"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#252B3B] text-[#8B95AB] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto font-mono-code text-xs leading-5">
        {!diffData.diff.trim() ? (
          <div className="p-6 text-[#6F7B94]">No textual diff available for this file.</div>
        ) : (
          <div className="min-w-max py-2">
            {lines.map((line, idx) => {
              const rowClass =
                line.kind === "add"
                  ? "bg-emerald-500/12 text-emerald-200"
                  : line.kind === "del"
                    ? "bg-rose-500/12 text-rose-200"
                    : line.kind === "hunk"
                      ? "bg-sky-500/10 text-sky-300 font-semibold"
                      : line.kind === "meta"
                        ? "text-[#64708A]"
                        : "text-[#C5CDDE]";

              return (
                <div key={idx} className={`flex items-center px-2 ${rowClass}`}>
                  <span className="w-10 shrink-0 select-none text-right pr-2 text-[#525C73]">
                    {line.oldLine ?? ""}
                  </span>
                  <span className="w-10 shrink-0 select-none text-right pr-3 text-[#525C73]">
                    {line.newLine ?? ""}
                  </span>
                  <span className="whitespace-pre flex-1">{line.text}</span>
                  {line.kind === "hunk" &&
                    line.hunkPatch &&
                    onStageHunk &&
                    !diffData.is_untracked && (
                      <button
                        type="button"
                        onClick={() => onStageHunk(line.hunkPatch!, diffData.staged)}
                        className="ml-3 shrink-0 px-2 py-0.5 rounded border border-[#2B3347] bg-[#1C202C] text-[10px] font-sans font-medium text-amber-300 hover:border-amber-500/50"
                      >
                        {diffData.staged ? "Unstage Hunk" : "Stage Hunk"}
                      </button>
                    )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
