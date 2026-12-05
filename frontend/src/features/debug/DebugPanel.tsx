import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Bug,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Send,
  Square,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type {
  DebugActionKind,
  DebugScope,
  DebugSessionInfo,
  DebugStackFrame,
  DebugVariable,
} from "../../lib/types";

interface WatchEntry {
  id: number;
  expr: string;
  result: string;
  type: string;
  isError?: boolean;
}

export interface BreakpointMeta {
  condition?: string;
  logMessage?: string;
}

interface DebugPanelProps {
  activeFilePath: string | null;
  session: DebugSessionInfo | null;
  frames: DebugStackFrame[];
  selectedFrameId: number | null;
  breakpointsByPath: Record<string, number[]>;
  breakpointMetaByPath?: Record<string, Record<number, BreakpointMeta>>;
  onStartDebug: () => void;
  onRestartDebug?: () => void;
  onAction: (action: DebugActionKind) => void;
  onSelectFrame: (frame: DebugStackFrame) => void;
  onJumpToBreakpoint: (path: string, line: number) => void;
  onRemoveBreakpoint: (path: string, line: number) => void;
  onUpdateBreakpointMeta?: (path: string, line: number, meta: BreakpointMeta) => void;
}

export function DebugPanel({
  activeFilePath,
  session,
  frames,
  selectedFrameId,
  breakpointsByPath,
  breakpointMetaByPath = {},
  onStartDebug,
  onRestartDebug,
  onAction,
  onSelectFrame,
  onJumpToBreakpoint,
  onRemoveBreakpoint,
  onUpdateBreakpointMeta,
}: DebugPanelProps) {
  const [scopes, setScopes] = useState<DebugScope[]>([]);
  const [expandedRefs, setExpandedRefs] = useState<Record<number, boolean>>({});
  const [varsByRef, setVarsByRef] = useState<Record<number, DebugVariable[]>>({});
  const [evalInput, setEvalInput] = useState("");
  const [watchHistory, setWatchHistory] = useState<WatchEntry[]>([]);
  const [editingBpKey, setEditingBpKey] = useState<string | null>(null);
  const [conditionDraft, setConditionDraft] = useState("");
  const [logDraft, setLogDraft] = useState("");

  const isRunning = session?.status === "running" || session?.status === "starting";
  const isPaused = session?.status === "paused";
  const isActive = isRunning || isPaused;
  const canStart = Boolean(activeFilePath && activeFilePath.endsWith(".py")) && !isActive;

  const loadVariablesForRef = useCallback(
    async (sessionId: string, variablesRef: number) => {
      if (variablesRef <= 0) return;
      try {
        const list = await pyforgeApi.getDebugVariables(sessionId, variablesRef);
        setVarsByRef((prev) => ({ ...prev, [variablesRef]: list }));
      } catch {
        // Ignore transient variable errors while stepping
      }
    },
    [],
  );

  // Load scopes & Locals automatically whenever paused frame changes
  useEffect(() => {
    if (!session || session.status !== "paused" || selectedFrameId === null) {
      setScopes([]);
      setVarsByRef({});
      setExpandedRefs({});
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const fetchedScopes = await pyforgeApi.getDebugScopes(session.session_id, selectedFrameId);
        if (cancelled) return;
        setScopes(fetchedScopes);
        if (fetchedScopes.length > 0) {
          const firstRef = fetchedScopes[0].variables_reference;
          setExpandedRefs({ [firstRef]: true });
          await loadVariablesForRef(session.session_id, firstRef);
        }
      } catch {
        if (!cancelled) setScopes([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session?.session_id, session?.status, selectedFrameId, loadVariablesForRef]);

  const toggleExpandRef = (variablesRef: number) => {
    const next = !expandedRefs[variablesRef];
    setExpandedRefs((prev) => ({ ...prev, [variablesRef]: next }));
    if (next && session && !varsByRef[variablesRef]) {
      void loadVariablesForRef(session.session_id, variablesRef);
    }
  };

  const handleEvaluate = async () => {
    const expr = evalInput.trim();
    if (!expr || !session || session.status !== "paused") return;
    setEvalInput("");
    try {
      const res = await pyforgeApi.evaluateDebug(
        session.session_id,
        expr,
        selectedFrameId ?? undefined,
      );
      setWatchHistory((prev) => [
        { id: Date.now(), expr, result: res.result, type: res.type },
        ...prev.slice(0, 14),
      ]);
    } catch (err) {
      setWatchHistory((prev) => [
        {
          id: Date.now(),
          expr,
          result: err instanceof Error ? err.message : "Evaluation failed",
          type: "error",
          isError: true,
        },
        ...prev.slice(0, 14),
      ]);
    }
  };

  const renderVariableList = (vars: DebugVariable[], depth = 0) =>
    vars.map((v) => {
      const expandable = v.variables_reference > 0;
      const isExpanded = !!expandedRefs[v.variables_reference];
      const children = varsByRef[v.variables_reference] ?? [];
      return (
        <div key={`${depth}:${v.name}:${v.variables_reference}`}>
          <div
            style={{ paddingLeft: `${depth * 12 + 8}px` }}
            onClick={() => expandable && toggleExpandRef(v.variables_reference)}
            className={`pr-2 py-0.5 flex items-baseline gap-1.5 text-[11px] font-mono-code ${
              expandable ? "cursor-pointer hover:bg-[#1C202C]" : ""
            }`}
          >
            <span className="w-3 shrink-0 text-[#6F7B94]">
              {expandable ? (
                isExpanded ? (
                  <ChevronDown className="h-3 w-3 inline" />
                ) : (
                  <ChevronRight className="h-3 w-3 inline" />
                )
              ) : null}
            </span>
            <span className="text-sky-300 shrink-0">{v.name}</span>
            <span className="text-[#5F6A82]">=</span>
            <span className="text-amber-200 truncate" title={v.value}>
              {v.value}
            </span>
            {v.type && <span className="text-[10px] text-[#5F6A82] ml-auto shrink-0">{v.type}</span>}
          </div>
          {expandable && isExpanded && renderVariableList(children, depth + 1)}
        </div>
      );
    });

  const allBreakpoints = Object.entries(breakpointsByPath).flatMap(([path, lines]) =>
    lines.map((line) => ({ path, line })),
  );

  return (
    <aside className="w-72 shrink-0 border-r border-[#252B3B] bg-[#13161E] flex flex-col select-none">
      {/* Header */}
      <div className="h-9 px-3 border-b border-[#252B3B] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B95AB] flex items-center gap-1.5">
          <Bug className="h-3.5 w-3.5 text-amber-400" />
          Debug
        </span>
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
            isPaused
              ? "bg-amber-500/20 text-amber-300"
              : isRunning
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-[#1E2432] text-[#7E8AA3]"
          }`}
        >
          {isPaused ? "Paused" : isRunning ? "Running" : "Idle"}
        </span>
      </div>

      {/* Controls Bar */}
      <div className="p-2.5 border-b border-[#252B3B] space-y-2">
        {!isActive ? (
          <button
            type="button"
            disabled={!canStart}
            onClick={onStartDebug}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-amber-500 text-[#0F1115] hover:bg-amber-400 disabled:opacity-40 transition-colors"
          >
            <Bug className="h-3.5 w-3.5" />
            Start Debugging (F5)
          </button>
        ) : (
          <div className="flex items-center justify-between gap-1">
            {isPaused ? (
              <button
                type="button"
                title="Continue (F5)"
                onClick={() => onAction("continue")}
                className="flex-1 flex items-center justify-center p-1.5 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                title="Pause"
                onClick={() => onAction("pause")}
                className="flex-1 flex items-center justify-center p-1.5 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              disabled={!isPaused}
              title="Step Over (F10)"
              onClick={() => onAction("next")}
              className="flex-1 flex items-center justify-center p-1.5 rounded bg-[#1E2432] text-[#D5DCEB] hover:text-amber-300 disabled:opacity-40"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!isPaused}
              title="Step Into (F11)"
              onClick={() => onAction("stepIn")}
              className="flex-1 flex items-center justify-center p-1.5 rounded bg-[#1E2432] text-[#D5DCEB] hover:text-amber-300 disabled:opacity-40"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!isPaused}
              title="Step Out (Shift+F11)"
              onClick={() => onAction("stepOut")}
              className="flex-1 flex items-center justify-center p-1.5 rounded bg-[#1E2432] text-[#D5DCEB] hover:text-amber-300 disabled:opacity-40"
            >
              <ArrowUpFromLine className="h-3.5 w-3.5" />
            </button>
            {onRestartDebug && (
              <button
                type="button"
                title="Restart Debugging (Ctrl+Shift+F5)"
                onClick={onRestartDebug}
                className="flex-1 flex items-center justify-center p-1.5 rounded bg-[#1E2432] text-[#D5DCEB] hover:text-amber-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              title="Stop Debugging (Shift+F5)"
              onClick={() => onAction("stop")}
              className="flex-1 flex items-center justify-center p-1.5 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Inspector Sections */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#252B3B]">
        {/* Variables */}
        <section className="py-2">
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6F7B94]">
            Variables
          </div>
          {!isPaused ? (
            <div className="px-3 py-1 text-xs text-[#5F6A82]">
              Pause on a breakpoint to inspect locals &amp; globals.
            </div>
          ) : scopes.length === 0 ? (
            <div className="px-3 py-1 text-xs text-[#5F6A82]">Loading scopes...</div>
          ) : (
            scopes.map((scope) => {
              const isOpen = !!expandedRefs[scope.variables_reference];
              const vars = varsByRef[scope.variables_reference] ?? [];
              return (
                <div key={scope.variables_reference}>
                  <button
                    type="button"
                    onClick={() => toggleExpandRef(scope.variables_reference)}
                    className="w-full px-2.5 py-1 flex items-center gap-1 text-xs font-medium text-[#D5DCEB] hover:bg-[#1C202C]"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-3 w-3 text-[#6F7B94]" />
                    ) : (
                      <ChevronRight className="h-3 w-3 text-[#6F7B94]" />
                    )}
                    <span>{scope.name}</span>
                  </button>
                  {isOpen && renderVariableList(vars, 1)}
                </div>
              );
            })
          )}
        </section>

        {/* Watch / Evaluate */}
        <section className="py-2 px-2.5 space-y-2">
          <div className="px-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6F7B94]">
            Watch / Evaluate
          </div>
          <form
            className="flex gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              void handleEvaluate();
            }}
          >
            <input
              id="debug-eval-input"
              name="debugExpression"
              aria-label="Evaluate Python expression"
              type="text"
              disabled={!isPaused}
              value={evalInput}
              onChange={(e) => setEvalInput(e.target.value)}
              placeholder={isPaused ? "e.g. len(items)" : "Paused to evaluate..."}
              className="flex-1 min-w-0 rounded border border-[#2B3347] bg-[#0F1115] px-2 py-1 text-[11px] font-mono-code text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none disabled:opacity-40"
            />
            <button
              type="submit"
              disabled={!isPaused || !evalInput.trim()}
              aria-label="Evaluate expression"
              className="p-1.5 rounded bg-[#1E2432] text-amber-300 hover:bg-[#273044] disabled:opacity-40"
            >
              <Send className="h-3 w-3" />
            </button>
          </form>
          {watchHistory.length > 0 && (
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {watchHistory.map((item) => (
                <div
                  key={item.id}
                  className="px-2 py-1 rounded bg-[#0F1115] border border-[#1E2432] font-mono-code text-[11px]"
                >
                  <div className="text-[#8B95AB] truncate">&gt; {item.expr}</div>
                  <div
                    className={`truncate ${item.isError ? "text-rose-400" : "text-emerald-300"}`}
                    title={item.result}
                  >
                    {item.result}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Call Stack */}
        <section className="py-2">
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6F7B94]">
            Call Stack
          </div>
          {frames.length === 0 ? (
            <div className="px-3 py-1 text-xs text-[#5F6A82]">Not paused.</div>
          ) : (
            frames.map((frame) => {
              const selected = frame.id === selectedFrameId;
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => onSelectFrame(frame)}
                  className={`w-full px-3 py-1 flex items-center justify-between gap-2 text-left text-[11px] transition-colors ${
                    selected
                      ? "bg-amber-500/15 text-amber-200"
                      : "text-[#C5CDDE] hover:bg-[#1C202C]"
                  }`}
                >
                  <span className="font-mono-code truncate">{frame.name}</span>
                  <span className="font-mono-code text-[10px] text-[#6F7B94] shrink-0">
                    {frame.path ? `${frame.path.split("/").pop()}:${frame.line}` : `:${frame.line}`}
                  </span>
                </button>
              );
            })
          )}
        </section>

        {/* Breakpoints */}
        <section className="py-2">
          <div className="px-3 pb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#6F7B94]">
            <span>Breakpoints</span>
            <span>{allBreakpoints.length}</span>
          </div>
          {allBreakpoints.length === 0 ? (
            <div className="px-3 py-1 text-xs text-[#5F6A82]">
              Click the editor gutter (or press F9) on any Python line.
            </div>
          ) : (
            allBreakpoints.map((bp) => {
              const bpKey = `${bp.path}:${bp.line}`;
              const meta = breakpointMetaByPath[bp.path]?.[bp.line];
              const isEditing = editingBpKey === bpKey;
              return (
                <div key={bpKey} className="border-b border-[#1B202C] last:border-b-0">
                  <div
                    onClick={() => onJumpToBreakpoint(bp.path, bp.line)}
                    className="group px-3 py-1 flex items-center justify-between gap-2 text-[11px] hover:bg-[#1C202C] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0 font-mono-code text-[#C5CDDE]">
                      <CircleDot
                        className={`h-3 w-3 shrink-0 ${
                          meta?.logMessage
                            ? "text-sky-400"
                            : meta?.condition
                              ? "text-amber-400"
                              : "text-rose-500"
                        }`}
                      />
                      <span className="truncate">{bp.path}</span>
                      <span className="text-amber-300 shrink-0">:{bp.line}</span>
                      {meta?.condition && (
                        <span
                          className="px-1 rounded bg-amber-500/15 text-amber-300 text-[9px] truncate max-w-16"
                          title={`Condition: ${meta.condition}`}
                        >
                          if {meta.condition}
                        </span>
                      )}
                      {meta?.logMessage && (
                        <span
                          className="px-1 rounded bg-sky-500/15 text-sky-300 text-[9px] truncate max-w-16"
                          title={`Logpoint: ${meta.logMessage}`}
                        >
                          log
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {onUpdateBreakpointMeta && (
                        <button
                          type="button"
                          title="Edit condition / logpoint"
                          aria-label={`Edit breakpoint ${bp.path}:${bp.line}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isEditing) {
                              setEditingBpKey(null);
                            } else {
                              setEditingBpKey(bpKey);
                              setConditionDraft(meta?.condition ?? "");
                              setLogDraft(meta?.logMessage ?? "");
                            }
                          }}
                          className="p-0.5 rounded text-[#6F7B94] hover:text-amber-300"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove breakpoint ${bp.path}:${bp.line}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isEditing) setEditingBpKey(null);
                          onRemoveBreakpoint(bp.path, bp.line);
                        }}
                        className="p-0.5 rounded text-[#6F7B94] hover:text-rose-300"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  {isEditing && onUpdateBreakpointMeta && (
                    <form
                      onClick={(e) => e.stopPropagation()}
                      onSubmit={(e) => {
                        e.preventDefault();
                        onUpdateBreakpointMeta(bp.path, bp.line, {
                          condition: conditionDraft.trim() || undefined,
                          logMessage: logDraft.trim() || undefined,
                        });
                        setEditingBpKey(null);
                      }}
                      className="px-3 py-1.5 bg-[#0F1115] space-y-1.5 text-[11px]"
                    >
                      <input
                        type="text"
                        value={conditionDraft}
                        onChange={(e) => setConditionDraft(e.target.value)}
                        placeholder="Condition (e.g. i == 5)"
                        className="w-full px-2 py-1 rounded bg-[#151821] border border-[#252B3B] focus:border-amber-500/70 focus:outline-none font-mono-code text-[11px] text-slate-200"
                      />
                      <input
                        type="text"
                        value={logDraft}
                        onChange={(e) => setLogDraft(e.target.value)}
                        placeholder="Logpoint message (e.g. val={x})"
                        className="w-full px-2 py-1 rounded bg-[#151821] border border-[#252B3B] focus:border-sky-500/70 focus:outline-none font-mono-code text-[11px] text-slate-200"
                      />
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingBpKey(null)}
                          className="px-2 py-0.5 rounded text-[10px] text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500 text-[#0F1115] hover:bg-amber-400"
                        >
                          Apply
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </aside>
  );
}
