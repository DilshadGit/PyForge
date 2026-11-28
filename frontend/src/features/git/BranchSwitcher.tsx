import { Check, ChevronUp, GitBranch, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { GitBranchInfo, GitStatusResponse } from "../../lib/types";

interface BranchSwitcherProps {
  status: GitStatusResponse | null;
  branches: GitBranchInfo[];
  onCheckout: (branch: string, create?: boolean) => Promise<void>;
  onOpenPopover: () => void;
}

export function BranchSwitcher({
  status,
  branches,
  onCheckout,
  onOpenPopover,
}: BranchSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [newBranch, setNewBranch] = useState("");
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  if (!status?.is_repo) return null;

  const dirtyCount = status.changes.length;

  const runCheckout = async (name: string, create = false) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await onCheckout(trimmed, create);
      setNewBranch("");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) onOpenPopover();
        }}
        title="Switch or create Git branch"
        className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#222838] text-[11px] text-[#D5DCEB] transition-colors"
      >
        <GitBranch className="h-3 w-3 text-amber-400" />
        <span className="font-mono-code max-w-36 truncate">{status.branch ?? "detached"}</span>
        {dirtyCount > 0 && <span className="text-amber-400 font-semibold">*</span>}
        {(status.ahead > 0 || status.behind > 0) && (
          <span className="text-[10px] text-[#8B95AB]">
            {status.ahead > 0 ? `↑${status.ahead}` : ""}
            {status.behind > 0 ? `↓${status.behind}` : ""}
          </span>
        )}
        <ChevronUp className="h-3 w-3 text-[#6F7B94]" />
      </button>

      {open && (
        <div className="absolute bottom-8 left-0 z-50 w-72 rounded-lg border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden">
          <div className="px-3 py-2 border-b border-[#252B3B] flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              Git Branches
            </span>
            <span className="text-[11px] text-[#6F7B94]">{branches.length} local</span>
          </div>

          <form
            className="p-2 border-b border-[#252B3B] flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              void runCheckout(newBranch, true);
            }}
          >
            <input
              id="new-git-branch-input"
              name="newGitBranch"
              aria-label="Create new Git branch"
              type="text"
              value={newBranch}
              onChange={(e) => setNewBranch(e.target.value)}
              placeholder="New branch name..."
              className="flex-1 min-w-0 rounded border border-[#2B3347] bg-[#0F1115] px-2 py-1 text-[11px] font-mono-code text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !newBranch.trim()}
              title="Create and checkout branch"
              className="px-2 py-1 rounded bg-amber-500 text-[#0F1115] text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-40 flex items-center gap-0.5"
            >
              <Plus className="h-3 w-3" />
              New
            </button>
          </form>

          <div className="max-h-56 overflow-y-auto py-1">
            {branches.map((branch) => (
              <button
                key={branch.name}
                type="button"
                disabled={busy}
                onClick={() => !branch.is_current && void runCheckout(branch.name, false)}
                className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-[#1E2432] transition-colors ${
                  branch.is_current ? "bg-amber-500/10 text-amber-200 font-medium" : "text-[#C5CDDE]"
                }`}
              >
                <span className="font-mono-code truncate">{branch.name}</span>
                {branch.is_current && <Check className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
