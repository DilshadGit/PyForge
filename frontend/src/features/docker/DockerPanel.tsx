import { Container, Play, RefreshCw, RotateCw, Square, Terminal } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { DockerStatusResponse } from "../../lib/types";

interface DockerPanelProps {
  onNotify: (message: string, isError?: boolean) => void;
}

export function DockerPanel({ onNotify }: DockerPanelProps) {
  const [status, setStatus] = useState<DockerStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [logsOutput, setLogsOutput] = useState<string>("");
  const [selectedName, setSelectedName] = useState<string>("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await pyforgeApi.dockerStatus();
      setStatus(res);
    } catch (err) {
      setStatus({
        available: false,
        has_compose: false,
        containers: [],
        error: err instanceof Error ? err.message : "Failed to query Docker",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleContainer = async (
    id: string,
    name: string,
    action: "start" | "stop" | "restart" | "logs",
  ) => {
    setLoading(true);
    try {
      const res = await pyforgeApi.dockerContainerAction(id, action);
      if (action === "logs") {
        setSelectedName(name);
        setLogsOutput(res.output || "(no logs)");
      } else {
        onNotify(res.ok ? `${name}: ${action} complete` : res.output || `${action} failed`, !res.ok);
        await refresh();
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `Docker ${action} failed`, true);
    } finally {
      setLoading(false);
    }
  };

  const handleCompose = async (action: "up" | "down") => {
    setLoading(true);
    try {
      const res = await pyforgeApi.dockerComposeAction(action);
      onNotify(
        res.ok ? `docker compose ${action} succeeded` : res.output || `compose ${action} failed`,
        !res.ok,
      );
      if (res.output) {
        setSelectedName(`docker compose ${action}`);
        setLogsOutput(res.output);
      }
      await refresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `compose ${action} failed`, true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex text-xs">
      <div className="flex-1 min-w-0 flex flex-col border-r border-[#252B3B]">
        <div className="px-3 py-1.5 border-b border-[#252B3B] bg-[#13161E] flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-semibold text-[#E6E9F0]">
            <Container className="h-3.5 w-3.5 text-sky-400" />
            Containers ({status?.containers.length ?? 0})
          </span>
          <div className="flex items-center gap-1.5">
            {status?.has_compose && (
              <>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCompose("up")}
                  className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-medium hover:bg-emerald-500/30 disabled:opacity-40"
                >
                  Compose Up
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCompose("down")}
                  className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-medium hover:bg-rose-500/30 disabled:opacity-40"
                >
                  Compose Down
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void refresh()}
              title="Refresh containers"
              className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#1D2230]">
          {status?.error ? (
            <div className="p-3 text-[#8B95AB]">{status.error}</div>
          ) : !status || status.containers.length === 0 ? (
            <div className="p-3 text-[#6F7B94]">No Docker containers found.</div>
          ) : (
            status.containers.map((c) => {
              const running = c.state.toLowerCase() === "running";
              return (
                <div
                  key={c.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#171B26]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          running ? "bg-emerald-400" : "bg-[#525C73]"
                        }`}
                      />
                      <span className="font-mono-code font-semibold text-[#E6E9F0] truncate">
                        {c.name}
                      </span>
                      <span className="text-[10px] text-[#8B95AB] truncate">{c.image}</span>
                    </div>
                    <div className="text-[10px] text-[#6F7B94] pl-4 truncate">
                      {c.status} {c.ports ? `· ${c.ports}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!running ? (
                      <button
                        type="button"
                        title="Start"
                        onClick={() => void handleContainer(c.id, c.name, "start")}
                        className="p-1 rounded border border-[#2B3347] bg-[#1C202C] text-emerald-300 hover:border-emerald-500/60"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        title="Stop"
                        onClick={() => void handleContainer(c.id, c.name, "stop")}
                        className="p-1 rounded border border-[#2B3347] bg-[#1C202C] text-rose-300 hover:border-rose-500/60"
                      >
                        <Square className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Restart"
                      onClick={() => void handleContainer(c.id, c.name, "restart")}
                      className="p-1 rounded border border-[#2B3347] bg-[#1C202C] text-amber-300 hover:border-amber-500/60"
                    >
                      <RotateCw className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="View Logs"
                      onClick={() => void handleContainer(c.id, c.name, "logs")}
                      className="p-1 rounded border border-[#2B3347] bg-[#1C202C] text-sky-300 hover:border-sky-500/60"
                    >
                      <Terminal className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="w-2/5 min-w-0 flex flex-col bg-[#0F1115]">
        <div className="px-3 py-1.5 border-b border-[#252B3B] bg-[#13161E] text-[11px] font-medium text-[#9AA5BE] truncate">
          {selectedName ? `Logs: ${selectedName}` : "Container Logs"}
        </div>
        <pre className="flex-1 overflow-auto p-2.5 font-mono-code text-[11px] text-[#C5CDDE] whitespace-pre-wrap">
          {logsOutput || "Click the Logs icon on any container to inspect recent output."}
        </pre>
      </div>
    </div>
  );
}
