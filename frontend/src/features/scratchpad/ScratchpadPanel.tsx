import { Play, RotateCw, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ScratchpadExecResponse, ScratchpadVar } from "../../lib/types";

export interface ScratchpadEntry {
  id: number;
  label: string;
  code: string;
  response: ScratchpadExecResponse;
}

interface ScratchpadPanelProps {
  workspacePath: string | null;
  entries: ScratchpadEntry[];
  variables: ScratchpadVar[];
  executing: boolean;
  onExecute: (code: string, label?: string) => Promise<void>;
  onResetKernel: () => void;
  onClearEntries: () => void;
}

export function ScratchpadPanel({
  workspacePath,
  entries,
  variables,
  executing,
  onExecute,
  onResetKernel,
  onClearEntries,
}: ScratchpadPanelProps) {
  const [inputCode, setInputCode] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (entries.length > 0 && typeof endRef.current?.scrollIntoView === "function") {
      endRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [entries.length]);

  const submit = async () => {
    const trimmed = inputCode.trim();
    if (!trimmed || !workspacePath || executing) return;
    setInputCode("");
    await onExecute(trimmed, "Scratchpad");
  };

  return (
    <div className="flex-1 min-h-0 flex bg-[#0F1115]">
      {/* Left/Main Interactive Output & Input */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-7 px-3 border-b border-[#1E2432] bg-[#12151D] flex items-center justify-between text-[11px] text-[#8B95AB] select-none">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3 w-3 text-amber-400" />
            <span className="text-[#D5DCEB] font-medium">Live Python Scratchpad</span>
            <span className="text-[10px] text-[#6F7B94]">
              Shift+Enter runs selection or # %% cell from editor
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!workspacePath || executing}
              title="Reset persistent Python kernel"
              onClick={onResetKernel}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[#222838] text-[#9AA5BE] hover:text-amber-300 disabled:opacity-40"
            >
              <RotateCw className="h-3 w-3" />
              Reset Kernel
            </button>
            <button
              type="button"
              title="Clear scratchpad history"
              onClick={onClearEntries}
              className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Cell Output Log */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2 font-mono-code text-xs">
          {entries.length === 0 ? (
            <div className="text-[#5F6A82]">
              Variables persist across cells in your active Python interpreter. Type Python below or
              press <span className="text-amber-300">Shift+Enter</span> in any <code>.py</code>{" "}
              file to run a selection or <code># %%</code> cell.
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-md border border-[#1E2432] bg-[#13161E] px-2.5 py-1.5 space-y-1"
              >
                <div className="flex items-center justify-between text-[10px] text-[#6F7B94]">
                  <span>
                    In [{entry.response.exec_count}] · {entry.label}
                  </span>
                  <span>{entry.response.duration_ms} ms</span>
                </div>
                <pre className="m-0 text-[#9AA5BE] whitespace-pre-wrap text-[11px] max-h-20 overflow-y-auto">
                  {entry.code}
                </pre>
                {entry.response.stdout && (
                  <pre className="m-0 text-[#E6E9F0] whitespace-pre-wrap">
                    {entry.response.stdout}
                  </pre>
                )}
                {entry.response.stderr && (
                  <pre className="m-0 text-rose-300 whitespace-pre-wrap">
                    {entry.response.stderr}
                  </pre>
                )}
                {entry.response.rich_table && entry.response.rich_table.columns.length > 0 ? (
                  <div className="overflow-x-auto rounded border border-[#252B3B]">
                    <div className="px-2 py-1 text-[10px] text-[#8B95AB] bg-[#151821] border-b border-[#252B3B]">
                      DataFrame ({entry.response.rich_table.total_rows} rows)
                    </div>
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-[#151821] text-[#E6E9F0]">
                        <tr>
                          {entry.response.rich_table.columns.map((col, idx) => (
                            <th key={idx} className="px-2 py-1 border-b border-[#252B3B] font-semibold">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {entry.response.rich_table.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[#171B26]">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-2 py-1 border-b border-[#1E2432] text-[#C5CDDE] max-w-xs truncate">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  entry.response.result !== null && (
                    <div className="text-amber-300">
                      Out [{entry.response.exec_count}]: {entry.response.result}
                    </div>
                  )
                )}
                {entry.response.rich_images && entry.response.rich_images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {entry.response.rich_images.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`Plot ${idx + 1}`}
                        className="max-w-full max-h-64 rounded border border-[#252B3B] bg-white"
                      />
                    ))}
                  </div>
                )}
                {entry.response.error && (
                  <pre className="m-0 text-rose-400 whitespace-pre-wrap text-[11px]">
                    {entry.response.error}
                  </pre>
                )}
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        {/* Interactive Cell Input */}
        <form
          className="px-2.5 py-1.5 border-t border-[#1E2432] bg-[#12151D] flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <span className="font-mono-code text-xs text-amber-400 select-none">&gt;&gt;&gt;</span>
          <input
            id="scratchpad-input"
            name="scratchpadCode"
            aria-label="Live Python Scratchpad input"
            type="text"
            disabled={!workspacePath || executing}
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            placeholder={
              workspacePath ? "Run Python snippet in persistent kernel..." : "Open a folder first"
            }
            className="flex-1 bg-transparent font-mono-code text-xs text-[#E6E9F0] placeholder:text-[#525C73] focus:outline-none disabled:opacity-40"
          />
          <button
            type="submit"
            disabled={!workspacePath || executing || !inputCode.trim()}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-[#0F1115] text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-40"
          >
            <Play className="h-3 w-3 fill-current" />
            {executing ? "..." : "Eval"}
          </button>
        </form>
      </div>

      {/* Right Kernel Variables Inspector */}
      <div className="w-56 shrink-0 border-l border-[#1E2432] bg-[#11141B] hidden md:flex flex-col select-none">
        <div className="h-7 px-2.5 border-b border-[#1E2432] flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#6F7B94]">
          <span>Kernel Vars</span>
          <span>{variables.length}</span>
        </div>
        <div className="flex-1 overflow-y-auto py-1 font-mono-code text-[11px]">
          {variables.length === 0 ? (
            <div className="px-2.5 py-2 text-[#525C73] font-sans">No variables yet.</div>
          ) : (
            variables.map((v) => (
              <div key={v.name} className="px-2.5 py-0.5 flex items-baseline gap-1.5">
                <span className="text-sky-300 shrink-0">{v.name}</span>
                <span className="text-[#525C73]">=</span>
                <span className="text-amber-200 truncate" title={`${v.type}: ${v.repr}`}>
                  {v.repr}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
