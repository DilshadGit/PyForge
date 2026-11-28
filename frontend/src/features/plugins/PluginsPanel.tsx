import { AlertCircle, Play, Puzzle, RefreshCw } from "lucide-react";
import type { PluginCommandResponse, PluginInfo } from "../../lib/types";

interface PluginsPanelProps {
  plugins: PluginInfo[];
  lastResult: PluginCommandResponse | null;
  runningKey: string | null;
  loading: boolean;
  onReload: () => void;
  onToggle: (pluginId: string, enabled: boolean) => void;
  onRunCommand: (pluginId: string, commandId: string) => void;
  onJumpToLocation: (path: string, line: number) => void;
}

export function PluginsPanel({
  plugins,
  lastResult,
  runningKey,
  loading,
  onReload,
  onToggle,
  onRunCommand,
  onJumpToLocation,
}: PluginsPanelProps) {
  return (
    <aside className="w-72 shrink-0 border-r border-[#252B3B] bg-[#13161E] flex flex-col select-none">
      <div className="h-9 px-3 border-b border-[#252B3B] flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B95AB] flex items-center gap-1.5">
          <Puzzle className="h-3.5 w-3.5 text-amber-400" />
          Plugins ({plugins.length})
        </span>
        <button
          type="button"
          title="Reload plugins from disk"
          onClick={onReload}
          className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#252B3B]">
        {/* Installed Plugins List */}
        <section className="p-2.5 space-y-2">
          {plugins.length === 0 ? (
            <div className="text-xs text-[#6F7B94] p-2">
              No plugins discovered in <code>plugins/</code> or <code>.pyforge/plugins/</code>.
            </div>
          ) : (
            plugins.map((plugin) => (
              <div
                key={plugin.id}
                className="rounded-lg border border-[#252B3B] bg-[#161A24] p-2.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#E6E9F0] truncate">
                        {plugin.name}
                      </span>
                      <span className="text-[10px] font-mono-code text-[#6F7B94]">
                        v{plugin.version}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="px-1.5 py-0.2 rounded bg-[#23293A] text-[9px] uppercase text-amber-300">
                        {plugin.source}
                      </span>
                      {plugin.author && (
                        <span className="text-[10px] text-[#6F7B94] truncate">{plugin.author}</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={plugin.enabled}
                    aria-label={`Toggle ${plugin.name}`}
                    onClick={() => onToggle(plugin.id, !plugin.enabled)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors shrink-0 ${
                      plugin.enabled
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "border-[#2B3347] bg-[#0F1115] text-[#6F7B94]"
                    }`}
                  >
                    {plugin.enabled ? "On" : "Off"}
                  </button>
                </div>

                {plugin.description && (
                  <p className="text-[11px] text-[#8B95AB] leading-snug">{plugin.description}</p>
                )}

                {plugin.error && (
                  <div className="flex items-start gap-1.5 text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2 py-1">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span className="break-words">{plugin.error}</span>
                  </div>
                )}

                {plugin.enabled && plugin.commands.length > 0 && (
                  <div className="flex flex-col gap-1 pt-0.5">
                    {plugin.commands.map((cmd) => {
                      const key = `${plugin.id}:${cmd.id}`;
                      const busy = runningKey === key;
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          disabled={busy}
                          onClick={() => onRunCommand(plugin.id, cmd.id)}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#0F1115] border border-[#252B3B] hover:border-amber-500/50 text-[11px] text-[#D5DCEB] hover:text-amber-200 transition-colors disabled:opacity-50"
                        >
                          <span className="truncate">{busy ? "Running..." : cmd.title}</span>
                          <Play className="h-3 w-3 text-amber-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))
          )}
        </section>

        {/* Latest Plugin Command Output */}
        {lastResult && (
          <section className="py-2">
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
              Plugin Output · {lastResult.plugin_id}
            </div>
            <div className="px-3 pb-1.5 text-xs text-[#E6E9F0] font-medium">
              {lastResult.summary}
            </div>

            {lastResult.items.length > 0 && (
              <div className="max-h-56 overflow-y-auto">
                {lastResult.items.map((item, idx) => {
                  const clickable = Boolean(item.path);
                  return (
                    <button
                      key={`${item.title}:${idx}`}
                      type="button"
                      disabled={!clickable}
                      onClick={() =>
                        item.path && onJumpToLocation(item.path, item.line ?? 1)
                      }
                      className={`w-full text-left px-3 py-1.5 text-[11px] transition-colors ${
                        clickable ? "hover:bg-[#1C202C] cursor-pointer" : "cursor-default"
                      }`}
                    >
                      <div className="text-[#D5DCEB] font-mono-code truncate" title={item.title}>
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div className="text-[10px] text-[#6F7B94] font-mono-code truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
