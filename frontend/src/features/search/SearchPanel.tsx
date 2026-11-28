import { CaseSensitive, FileCode2, Loader2, Regex, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { SearchMatch } from "../../lib/types";

interface SearchPanelProps {
  workspaceName: string | null;
  focusSignal: number;
  onJumpToMatch: (path: string, line: number, col: number) => void;
}

export function SearchPanel({ workspaceName, focusSignal, onJumpToMatch }: SearchPanelProps) {
  const [query, setQuery] = useState("");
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

  useEffect(() => {
    const trimmed = query.trim();
    if (!workspaceName || !trimmed) {
      setMatches([]);
      setTruncated(false);
      setError(null);
      setEngine(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await pyforgeApi.searchWorkspace(trimmed, caseSensitive, isRegex, 200);
        if (cancelled) return;
        setMatches(res.matches);
        setTruncated(res.truncated);
        setEngine(res.engine);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Search failed");
        setMatches([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [workspaceName, query, caseSensitive, isRegex]);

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
        <div className="relative flex items-center">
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
                <span className="px-1.5 py-0.2 rounded-full bg-[#23293A] text-[10px] text-[#8B95AB] shrink-0">
                  {fileMatches.length}
                </span>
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
