import { Columns2, FileCode2, GitCompare, Minus, Plus, X } from "lucide-react";
import { useState } from "react";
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

interface SideBySideRow {
  kind: "meta" | "hunk" | "pair";
  hunkText?: string;
  hunkPatch?: string;
  left?: ParsedDiffLine | null;
  right?: ParsedDiffLine | null;
}

function buildSideBySideRows(lines: ParsedDiffLine[]): SideBySideRow[] {
  const rows: SideBySideRow[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.kind === "meta") {
      rows.push({ kind: "meta", left: line, right: line });
      i += 1;
      continue;
    }
    if (line.kind === "hunk") {
      rows.push({ kind: "hunk", hunkText: line.text, hunkPatch: line.hunkPatch });
      i += 1;
      continue;
    }
    if (line.kind === "ctx") {
      rows.push({ kind: "pair", left: line, right: line });
      i += 1;
      continue;
    }
    // Pair consecutive deletions and additions side-by-side
    const dels: ParsedDiffLine[] = [];
    const adds: ParsedDiffLine[] = [];
    while (i < lines.length && lines[i].kind === "del") {
      dels.push(lines[i]);
      i += 1;
    }
    while (i < lines.length && lines[i].kind === "add") {
      adds.push(lines[i]);
      i += 1;
    }
    const maxLen = Math.max(dels.length, adds.length);
    for (let k = 0; k < maxLen; k += 1) {
      rows.push({
        kind: "pair",
        left: dels[k] ?? null,
        right: adds[k] ?? null,
      });
    }
  }
  return rows;
}

export function DiffViewer({
  diffData,
  onStageToggle,
  onStageHunk,
  onOpenFile,
  onClose,
}: DiffViewerProps) {
  const [viewMode, setViewMode] = useState<"unified" | "split">("unified");
  const lines = parseUnifiedDiff(diffData.diff);
  const splitRows = viewMode === "split" ? buildSideBySideRows(lines) : [];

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
            onClick={() => setViewMode((m) => (m === "unified" ? "split" : "unified"))}
            title="Toggle Unified / Side-by-Side Diff"
            className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs border ${
              viewMode === "split"
                ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                : "border-[#2B3347] bg-[#1C202C] hover:border-amber-500/50 text-[#D5DCEB]"
            }`}
          >
            <Columns2 className="h-3 w-3" />
            {viewMode === "split" ? "Side-by-Side" : "Unified"}
          </button>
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
        ) : viewMode === "split" ? (
          <div className="min-w-[760px] py-2">
            {splitRows.map((row, idx) => {
              if (row.kind === "meta") {
                return (
                  <div key={idx} className="px-3 text-[#64708A] whitespace-pre">
                    {row.left?.text}
                  </div>
                );
              }
              if (row.kind === "hunk") {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between px-3 py-0.5 bg-sky-500/10 text-sky-300 font-semibold"
                  >
                    <span className="whitespace-pre">{row.hunkText}</span>
                    {row.hunkPatch && onStageHunk && !diffData.is_untracked && (
                      <button
                        type="button"
                        onClick={() => onStageHunk(row.hunkPatch!, diffData.staged)}
                        className="ml-3 shrink-0 px-2 py-0.5 rounded border border-[#2B3347] bg-[#1C202C] text-[10px] font-sans font-medium text-amber-300 hover:border-amber-500/50"
                      >
                        {diffData.staged ? "Unstage Hunk" : "Stage Hunk"}
                      </button>
                    )}
                  </div>
                );
              }
              const left = row.left;
              const right = row.right;
              const leftCls =
                left?.kind === "del"
                  ? "bg-rose-500/12 text-rose-200"
                  : left
                    ? "text-[#C5CDDE]"
                    : "bg-[#12151E]";
              const rightCls =
                right?.kind === "add"
                  ? "bg-emerald-500/12 text-emerald-200"
                  : right
                    ? "text-[#C5CDDE]"
                    : "bg-[#12151E]";
              return (
                <div key={idx} className="grid grid-cols-2 border-b border-[#161A24]/60">
                  <div className={`flex px-2 min-w-0 border-r border-[#252B3B] ${leftCls}`}>
                    <span className="w-9 shrink-0 select-none text-right pr-2 text-[#525C73]">
                      {left?.oldLine ?? ""}
                    </span>
                    <span className="whitespace-pre overflow-x-hidden text-ellipsis">
                      {left?.text ?? ""}
                    </span>
                  </div>
                  <div className={`flex px-2 min-w-0 ${rightCls}`}>
                    <span className="w-9 shrink-0 select-none text-right pr-2 text-[#525C73]">
                      {right?.newLine ?? ""}
                    </span>
                    <span className="whitespace-pre overflow-x-hidden text-ellipsis">
                      {right?.text ?? ""}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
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
