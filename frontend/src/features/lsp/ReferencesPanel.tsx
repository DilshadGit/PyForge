import { FileCode2, MapPin } from "lucide-react";
import type { LspReferenceLocation } from "../../lib/lspClient";

interface ReferencesPanelProps {
  label: string;
  locations: LspReferenceLocation[];
  loading: boolean;
  onNavigate: (loc: LspReferenceLocation) => void;
}

export function ReferencesPanel({
  label,
  locations,
  loading,
  onNavigate,
}: ReferencesPanelProps) {
  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-slate-400">
        Finding references…
      </div>
    );
  }

  if (locations.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-1 text-xs text-slate-500">
        <span>{label ? `No references found for "${label}".` : "Press Shift+F12 on a Python symbol to find all references."}</span>
      </div>
    );
  }

  const grouped = new Map<string, LspReferenceLocation[]>();
  for (const loc of locations) {
    const key = loc.path ?? loc.externalUri;
    const list = grouped.get(key) ?? [];
    list.push(loc);
    grouped.set(key, list);
  }

  return (
    <div className="h-full overflow-y-auto px-3 py-2 space-y-2 text-xs">
      <div className="flex items-center justify-between text-[11px] text-slate-400 pb-1 border-b border-[#202636]">
        <span>
          References{label ? ` for "${label}"` : ""} —{" "}
          <span className="text-amber-300 font-medium">{locations.length}</span>{" "}
          {locations.length === 1 ? "match" : "matches"} across{" "}
          <span className="text-slate-200">{grouped.size}</span>{" "}
          {grouped.size === 1 ? "file" : "files"}
        </span>
      </div>

      {Array.from(grouped.entries()).map(([fileKey, items]) => {
        const isWorkspace = items[0]?.path !== null;
        const displayName = isWorkspace
          ? fileKey
          : fileKey.split("/").slice(-2).join("/");
        return (
          <div key={fileKey} className="space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-200">
              <FileCode2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate font-mono">{displayName}</span>
              {!isWorkspace && (
                <span className="px-1.5 py-0.2 rounded bg-slate-800 text-[10px] text-slate-400">
                  external
                </span>
              )}
              <span className="text-[10px] text-slate-500">({items.length})</span>
            </div>

            <div className="pl-5 flex flex-wrap gap-1.5">
              {items.map((loc, idx) => (
                <button
                  key={`${fileKey}:${loc.line}:${loc.col}:${idx}`}
                  type="button"
                  onClick={() => onNavigate(loc)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#181D29] hover:bg-[#232A3B] border border-[#252B3B] text-slate-300 hover:text-amber-200 font-mono text-[11px] transition-colors"
                  title={fileKey}
                >
                  <MapPin className="w-3 h-3 text-amber-400/80" />
                  <span>
                    L{loc.line}:{loc.col}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
