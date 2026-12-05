import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Loader2,
  Regex,
  Replace,
  ReplaceAll,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { SearchMatch } from "../../lib/types";

interface SearchPanelProps {
  workspaceName: string | null;
  focusSignal: number;
  onJumpToMatch: (path: string, line: number, col: number) => void;
  onFilesReplaced?: (
    paths: string[],
    totalReplacements: number,
    filesChanged: number,
  ) => void;
}

export function SearchPanel({
  workspaceName,
  focusSignal,
  onJumpToMatch,
  onFilesReplaced,
}: SearchPanelProps) {
  const [query, setQuery] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [showReplace, setShowReplace] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [isRegex, setIsRegex] = useState(false);
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [engine, setEngine] = useState<"ripgrep" | "python" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusSignal]);

  const runSearch = useCallback(async () => {
    const trimmed = query.trim();
    if (!workspaceName || !trimmed) {
      setMatches([]);
      setTruncated(false);
      setError(null);
      setEngine(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await pyforgeApi.searchWorkspace(trimmed, caseSensitive, isRegex, 200);
      setMatches(res.matches);
      setTruncated(res.truncated);
      setEngine(res.engine);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, [workspaceName, query, caseSensitive, isRegex]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!workspaceName || !trimmed) {
      setMatches([]);
      setTruncated(false);
      setError(null);
      setEngine(null);
      return;
    }

    const timer = window.setTimeout(() => {
      void runSearch();
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [workspaceName, query, runSearch]);

  const handleReplace = useCallback(
    async (targetPaths?: string[]) => {
      const trimmed = query.trim();
      if (!workspaceName || !trimmed || replacing) return;

      setReplacing(true);
      setError(null);
      try {
        const res = await pyforgeApi.replaceInWorkspace(
          trimmed,
          replaceText,
          caseSensitive,
          isRegex,
          targetPaths,
        );
        const changedPaths = res.results.map((r) => r.path);
        onFilesReplaced?.(changedPaths, res.total_replacements, res.files_changed);
        await runSearch();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Replace failed");
      } finally {
        setReplacing(false);
      }
    },
    [
      workspaceName,
      query,
      replaceText,
      caseSensitive,
      isRegex,
      replacing,
      onFilesReplaced,
      runSearch,
    ],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, SearchMatch[]>();
    for (const match of matches) {
      const existing = map.get(match.path);
      if (existing) {
        existing.push(match);
      } else {
        map.set(match.path, [match]);
      }
    }
    return Array.from(map.entries());
  }, [matches]);

  return (
    <aside className="w-64 shrink-0 border-r border-[#252B3B] bg-[#13161E] flex flex-col select-none">
      <div className="h-9 px-3 border-b border-[#252B3B] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B95AB]">
          Search
        </span>
        {engine && (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1E2432] text-[#7E8AA3]">
            {engine}
          </span>
        )}
      </div>

      <div className="p-2.5 border-b border-[#252B3B] space-y-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Toggle Replace"
            title={showReplace ? "Hide Replace" : "Show Replace"}
            onClick={() => setShowReplace((v) => !v)}
            className="p-1 rounded text-[#8B95AB] hover:text-white hover:bg-[#1E2432] shrink-0"
          >
            {showReplace ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          <div className="relative flex items-center flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-[#6F7B94] absolute left-2.5 pointer-events-none" />
            <input
              ref={inputRef}
              id="project-search-input"
              name="projectSearch"
              aria-label="Search across workspace files"
              type="text"
              disabled={!workspaceName}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={workspaceName ? "Search in project..." : "Open a folder first"}
              className="w-full rounded-md border border-[#2B3347] bg-[#0F1115] pl-8 pr-7 py-1.5 text-xs text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none disabled:opacity-50"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute right-2 text-[#6F7B94] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {showReplace && (
          <div className="flex items-center gap-1 pl-6">
            <div className="relative flex items-center flex-1 min-w-0">
              <Replace className="h-3.5 w-3.5 text-[#6F7B94] absolute left-2.5 pointer-events-none" />
              <input
                id="project-replace-input"
                name="projectReplace"
                aria-label="Replace across workspace files"
                type="text"
                disabled={!workspaceName || replacing}
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="Replace with..."
                className="w-full rounded-md border border-[#2B3347] bg-[#0F1115] pl-8 pr-2 py-1.5 text-xs text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none disabled:opacity-50"
              />
            </div>
            <button
              type="button"
              title="Replace All in Workspace"
              aria-label="Replace All"
              disabled={!workspaceName || !query.trim() || matches.length === 0 || replacing}
              onClick={() => void handleReplace()}
              className="p-1.5 rounded border border-[#2B3347] bg-[#171B25] text-[#B8C1D6] hover:text-amber-300 hover:border-amber-500/60 disabled:opacity-40 disabled:pointer-events-none transition-colors shrink-0"
            >
              <ReplaceAll className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Match Case"
              aria-pressed={caseSensitive}
              onClick={() => setCaseSensitive((v) => !v)}
              className={`p-1 rounded border text-xs transition-colors ${
                caseSensitive
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-300"
                  : "border-[#252B3B] bg-[#171B25] text-[#8B95AB] hover:text-white"
              }`}
            >
              <CaseSensitive className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Use Regular Expression"
              aria-pressed={isRegex}
              onClick={() => setIsRegex((v) => !v)}
              className={`p-1 rounded border text-xs transition-colors ${
                isRegex
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-300"
                  : "border-[#252B3B] bg-[#171B25] text-[#8B95AB] hover:text-white"
              }`}
            >
              <Regex className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="text-[11px] text-[#6F7B94] flex items-center gap-1">
            {loading && <Loader2 className="h-3 w-3 animate-spin text-amber-400" />}
            {!loading && query.trim() && !error && (
              <span>
                {matches.length}
                {truncated ? "+" : ""} {matches.length === 1 ? "hit" : "hits"}
              </span>
            )}
          </div>
        </div>

        {error && (
          <div role="alert" className="text-[11px] text-rose-400 leading-snug">
            {error}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {!workspaceName ? (
          <div className="px-3 py-5 text-xs text-[#6F7B94]">
            Open a project workspace to search across files.
          </div>
        ) : !query.trim() ? (
          <div className="px-3 py-5 text-xs text-[#6F7B94] leading-relaxed">
            Type to search across your workspace. Click any match to jump straight to that line.
          </div>
        ) : grouped.length === 0 && !loading && !error ? (
          <div className="px-3 py-5 text-xs text-[#6F7B94]">No matches found.</div>
        ) : (
          grouped.map(([filePath, fileMatches]) => (
            <div key={filePath} className="mb-1">
              <div className="px-2.5 py-1 flex items-center justify-between gap-2 bg-[#161A24] text-[11px] font-medium text-[#D5DCEB]">
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <FileCode2 className="h-3 w-3 shrink-0 text-amber-400" />
                  <span className="truncate" title={filePath}>
                    {filePath}
                  </span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {showReplace && (
                    <button
                      type="button"
                      title={`Replace all in ${filePath}`}
                      aria-label={`Replace in ${filePath}`}
                      disabled={replacing}
                      onClick={() => void handleReplace([filePath])}
                      className="p-0.5 rounded text-[#8B95AB] hover:text-amber-300 hover:bg-[#23293A] disabled:opacity-40"
                    >
                      <Replace className="h-3 w-3" />
                    </button>
                  )}
                  <span className="px-1.5 py-0.2 rounded-full bg-[#23293A] text-[10px] text-[#8B95AB]">
                    {fileMatches.length}
                  </span>
                </div>
              </div>
              {fileMatches.map((m, idx) => (
                <button
                  key={`${m.path}:${m.line}:${m.col}:${idx}`}
                  type="button"
                  onClick={() => onJumpToMatch(m.path, m.line, m.col)}
                  className="w-full text-left px-3 py-1 hover:bg-[#1E2432] flex items-baseline gap-2 text-[11px] transition-colors"
                >
                  <span className="font-mono-code text-amber-400/80 shrink-0 w-7 text-right">
                    {m.line}
                  </span>
                  <span className="font-mono-code text-[#B8C1D6] truncate">
                    {m.text.trim()}
                  </span>
                </button>
              ))}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
