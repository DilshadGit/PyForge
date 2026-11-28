import { Check, ChevronUp, Cpu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PythonEnvInfo } from "../../lib/types";

interface EnvRibbonProps {
  envs: PythonEnvInfo[];
  onSelectEnv: (executable: string) => void;
}

export function EnvRibbon({ envs, onSelectEnv }: EnvRibbonProps) {
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const active = envs.find((e) => e.is_active) ?? envs[0] ?? null;

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div ref={popoverRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#222838] text-xs text-[#D5DCEB] transition-colors"
        title={active ? `Active Python: ${active.executable}` : "Select Python Environment"}
      >
        <span className="h-2 w-2 rounded-full bg-amber-400" />
        <Cpu className="h-3 w-3 text-amber-400" />
        <span className="font-medium">
          {active ? `Python ${active.version}` : "No Python Env"}
        </span>
        {active && <span className="text-[#8B95AB]">· {active.name}</span>}
        <ChevronUp className="h-3 w-3 text-[#6F7B94]" />
      </button>

      {open && (
        <div className="absolute bottom-8 left-0 z-50 w-80 rounded-lg border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden">
          <div className="px-3 py-2 border-b border-[#252B3B] flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              Python Environment Ribbon
            </span>
            <span className="text-[11px] text-[#6F7B94]">{envs.length} found</span>
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {envs.length === 0 ? (
              <div className="px-3 py-3 text-xs text-[#6F7B94]">
                No Python interpreters detected yet.
              </div>
            ) : (
              envs.map((env) => (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => {
                    onSelectEnv(env.executable);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 flex items-start justify-between gap-2 hover:bg-[#1E2432] transition-colors ${
                    env.is_active ? "bg-amber-500/10" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#E6E9F0]">
                      <span>Python {env.version}</span>
                      <span className="px-1.5 py-0.2 rounded bg-[#23293A] text-[10px] uppercase text-amber-300">
                        {env.kind}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#8B95AB] truncate">{env.name}</div>
                    <div className="text-[10px] text-[#5F6A82] font-mono-code truncate">
                      {env.executable}
                    </div>
                  </div>
                  {env.is_active && <Check className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
