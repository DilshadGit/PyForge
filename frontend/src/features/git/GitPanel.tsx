import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  ChevronRight,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  KeyRound,
  Minus,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  GitCommitEntry,
  GitFileChange,
  GitProviderAccount,
  GitStatusResponse,
} from "../../lib/types";
import { GitProviderIcon } from "./GitProviderIcon";

interface GitPanelProps {
  status: GitStatusResponse | null;
  commits: GitCommitEntry[];
  accounts?: GitProviderAccount[];
  activeDiffPath: string | null;
  loading: boolean;
  onRefresh: () => void;
  onOpenAccounts?: () => void;
  onOpenDiff: (path: string, staged: boolean) => void;
  onOpenFile: (path: string) => void;
  onStage: (paths: string[]) => void;
  onUnstage: (paths: string[]) => void;
  onCommit: (message: string, autoPush?: boolean) => Promise<boolean>;
  onPull?: () => Promise<void> | void;
  onPush?: () => Promise<void> | void;
}

function statusLetter(change: GitFileChange, stagedView: boolean): { letter: string; cls: string } {
  if (change.untracked) return { letter: "U", cls: "text-sky-400" };
  const raw = stagedView ? change.index_status : change.worktree_status;
  if (raw === "A") return { letter: "A", cls: "text-emerald-400" };
  if (raw === "D") return { letter: "D", cls: "text-rose-400" };
  if (raw === "R") return { letter: "R", cls: "text-purple-400" };
  return { letter: "M", cls: "text-amber-400" };
}

export function GitPanel({
  status,
  commits,
  accounts = [],
  activeDiffPath,
  loading,
  onRefresh,
  onOpenAccounts,
  onOpenDiff,
  onOpenFile,
  onStage,
  onUnstage,
  onCommit,
  onPull,
  onPush,
}: GitPanelProps) {
  const [commitMessage, setCommitMessage] = useState("");
  const [autoPush, setAutoPush] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [syncing, setSyncing] = useState<"pull" | "push" | null>(null);
  const [historyOpen, setHistoryOpen] = useState(true);

  const stagedChanges = (status?.changes ?? []).filter((c) => c.staged);
  const unstagedChanges = (status?.changes ?? []).filter((c) => c.unstaged);

  const stagedHasEnvFile = useMemo(
    () =>
      status?.changes.some((c) => {
        if (!c.staged) return false;
        const base = (c.path.split(/[/\\]/).pop() ?? c.path).toLowerCase();
        return (
          (base === ".env" || base.startsWith(".env.")) &&
          base !== ".env.example" &&
          base !== ".env.sample" &&
          base !== ".env.template"
        );
      }) ?? false,
    [status],
  );

  const submitCommit = async () => {
    const trimmed = commitMessage.trim();
    if (!trimmed || stagedChanges.length === 0) return;
    setCommitting(true);
    try {
      const ok = await onCommit(trimmed, autoPush);
      if (ok) {
        setCommitMessage("");
      }
    } finally {
      setCommitting(false);
    }
  };

  const renderChangeRow = (change: GitFileChange, stagedView: boolean) => {
    const badge = statusLetter(change, stagedView);
    const fileName = change.path.split("/").pop() ?? change.path;
    const dirPart = change.path.includes("/")
      ? change.path.slice(0, change.path.lastIndexOf("/"))
      : "";
    const isActive = activeDiffPath === change.path;

    return (
      <div
        key={`${stagedView ? "s" : "u"}:${change.path}`}
        onClick={() => onOpenDiff(change.path, stagedView)}
        className={`group px-2.5 py-1 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
          isActive
            ? "bg-amber-500/15 text-white"
            : "text-[#C5CDDE] hover:bg-[#1C202C] hover:text-white"
        }`}
      >
        <div className="min-w-0 flex items-baseline gap-1.5">
          <span className="truncate font-medium">{fileName}</span>
          {dirPart && <span className="text-[10px] text-[#5F6A82] truncate">{dirPart}</span>}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Open File"
            onClick={(e) => {
              e.stopPropagation();
              onOpenFile(change.path);
            }}
            className="hidden group-hover:inline-flex p-0.5 rounded hover:bg-[#2A3142] text-[#8B95AB] hover:text-white"
          >
            <FileCode2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            title={stagedView ? "Unstage file" : "Stage file"}
            onClick={(e) => {
              e.stopPropagation();
              if (stagedView) {
                onUnstage([change.path]);
              } else {
                onStage([change.path]);
              }
            }}
            className="hidden group-hover:inline-flex p-0.5 rounded hover:bg-[#2A3142] text-[#8B95AB] hover:text-amber-300"
          >
            {stagedView ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          </button>
          <span className={`font-mono-code text-[11px] font-semibold w-3 text-center ${badge.cls}`}>
            {badge.letter}
          </span>
        </div>
      </div>
    );
  };

  return (
    <aside className="w-72 shrink-0 border-r border-[#252B3B] bg-[#13161E] flex flex-col select-none">
      <div className="h-9 px-3 border-b border-[#252B3B] flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B95AB] flex items-center gap-1.5 truncate">
          <GitBranch className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          Source Control
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {status?.is_repo && onPull && (
            <button
              type="button"
              disabled={syncing !== null}
              title={`Git Pull${status.behind > 0 ? ` (${status.behind} behind)` : ""}`}
              aria-label="Git Pull"
              onClick={async () => {
                setSyncing("pull");
                try {
                  await onPull();
                } finally {
                  setSyncing(null);
                }
              }}
              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-sky-300 disabled:opacity-40 text-[10px]"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              {status.behind > 0 && <span>{status.behind}</span>}
            </button>
          )}
          {status?.is_repo && onPush && (
            <button
              type="button"
              disabled={syncing !== null}
              title={`Git Push${status.ahead > 0 ? ` (${status.ahead} ahead)` : ""}`}
              aria-label="Git Push"
              onClick={async () => {
                setSyncing("push");
                try {
                  await onPush();
                } finally {
                  setSyncing(null);
                }
              }}
              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-emerald-300 disabled:opacity-40 text-[10px]"
            >
              <ArrowUpFromLine className="h-3.5 w-3.5" />
              {status.ahead > 0 && <span>{status.ahead}</span>}
            </button>
          )}
          {onOpenAccounts && (
            <button
              type="button"
              title={
                accounts.length > 0
                  ? `Connected: ${accounts.map((a) => `${a.provider} (@${a.username})`).join(", ")}`
                  : "Connect GitHub / GitLab Account"
              }
              aria-label="GitHub and GitLab Accounts"
              onClick={onOpenAccounts}
              className="relative inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-amber-300"
            >
              {accounts.length > 0 ? (
                <GitProviderIcon
                  provider={accounts[0].provider}
                  className={`h-3.5 w-3.5 ${
                    accounts[0].provider === "github" ? "text-[#E6E9F0]" : "text-orange-400"
                  }`}
                />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              {accounts.length > 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          )}
          <button
            type="button"
            title="Refresh Git status"
            onClick={onRefresh}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {!status || !status.is_repo ? (
        <div className="p-4 text-xs text-[#6F7B94] leading-relaxed">
          Open a Git repository workspace to view changed files, inspect diffs, stage, commit, and
          switch branches.
        </div>
      ) : (
        <>
          {/* Commit Composer */}
          <div className="p-2.5 border-b border-[#252B3B] space-y-2">
            {stagedHasEnvFile && (
              <div className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200 leading-snug">
                Warning: <code>.env</code> file is staged. Verify no secrets or passwords are being committed.
              </div>
            )}
            <textarea
              id="git-commit-message"
              name="gitCommitMessage"
              aria-label="Git commit message"
              rows={2}
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void submitCommit();
                }
              }}
              placeholder="Commit message (Ctrl+Enter to commit)..."
              className="w-full resize-none rounded-md border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={committing || !commitMessage.trim() || stagedChanges.length === 0}
              onClick={() => void submitCommit()}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-amber-500 text-[#0F1115] hover:bg-amber-400 disabled:opacity-40 transition-colors"
            >
              <Check className="h-3.5 w-3.5" />
              {committing
                ? autoPush
                  ? "Committing & Pushing..."
                  : "Committing..."
                : autoPush
                  ? `Commit & Push (${stagedChanges.length} staged)`
                  : `Commit (${stagedChanges.length} staged)`}
            </button>
            <label className="flex items-center justify-between text-[11px] text-[#8B95AB] cursor-pointer select-none">
              <span className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={autoPush}
                  onChange={(e) => setAutoPush(e.target.checked)}
                  className="accent-amber-500"
                />
                Auto-push to remote after commit
              </span>
              {accounts.length > 0 && (
                <span className="text-[10px] text-emerald-400 truncate max-w-24">
                  @{accounts[0].username}
                </span>
              )}
            </label>
          </div>

          {/* Changed Files & History */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#252B3B]">
            {/* Staged Changes */}
            <section className="py-2">
              <div className="px-3 pb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#6F7B94]">
                <span>Staged Changes ({stagedChanges.length})</span>
                {stagedChanges.length > 0 && (
                  <button
                    type="button"
                    title="Unstage all"
                    onClick={() => onUnstage([])}
                    className="p-0.5 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-amber-300"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                )}
              </div>
              {stagedChanges.length === 0 ? (
                <div className="px-3 py-1 text-[11px] text-[#525C73]">No staged files.</div>
              ) : (
                stagedChanges.map((c) => renderChangeRow(c, true))
              )}
            </section>

            {/* Unstaged / Untracked Changes */}
            <section className="py-2">
              <div className="px-3 pb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#6F7B94]">
                <span>Changes ({unstagedChanges.length})</span>
                {unstagedChanges.length > 0 && (
                  <button
                    type="button"
                    title="Stage all changes"
                    onClick={() => onStage([])}
                    className="p-0.5 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-emerald-300"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                )}
              </div>
              {unstagedChanges.length === 0 ? (
                <div className="px-3 py-1 text-[11px] text-[#525C73]">Working tree clean.</div>
              ) : (
                unstagedChanges.map((c) => renderChangeRow(c, false))
              )}
            </section>

            {/* Recent Commits */}
            <section className="py-2">
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                className="w-full px-3 pb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#6F7B94] hover:text-[#D5DCEB]"
              >
                {historyOpen ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                <span>Recent Commits ({commits.length})</span>
              </button>
              {historyOpen && (
                <div className="space-y-0.5">
                  {commits.length === 0 ? (
                    <div className="px-3 py-1 text-[11px] text-[#525C73]">No commits yet.</div>
                  ) : (
                    commits.map((entry) => (
                      <div key={entry.sha} className="px-3 py-1 hover:bg-[#1A1F2B]">
                        <div className="flex items-center gap-1.5 text-[11px] text-[#D5DCEB]">
                          <GitCommitHorizontal className="h-3 w-3 text-amber-400 shrink-0" />
                          <span className="font-mono-code text-amber-300/90 shrink-0">
                            {entry.short_sha}
                          </span>
                          <span className="truncate" title={entry.subject}>
                            {entry.subject}
                          </span>
                        </div>
                        <div className="pl-4 text-[10px] text-[#5F6A82] truncate">
                          {entry.author} · {entry.relative_date}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </aside>
  );
}
