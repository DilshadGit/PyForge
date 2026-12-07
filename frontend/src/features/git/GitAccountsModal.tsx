import { CheckCircle2, ExternalLink, FolderGit2, KeyRound, Trash2, X } from "lucide-react";
import { useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { GitProvider, GitProviderAccount } from "../../lib/types";
import { GitProviderIcon } from "./GitProviderIcon";

interface GitAccountsModalProps {
  isOpen: boolean;
  workspaceName: string | null;
  accounts: GitProviderAccount[];
  onClose: () => void;
  onRefreshAccounts: () => Promise<void>;
  onRefreshGit: () => Promise<void>;
  onNotify: (message: string, isError?: boolean) => void;
}

export function GitAccountsModal({
  isOpen,
  workspaceName,
  accounts,
  onClose,
  onRefreshAccounts,
  onRefreshGit,
  onNotify,
}: GitAccountsModalProps) {
  const [provider, setProvider] = useState<GitProvider>("github");
  const [token, setToken] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [connecting, setConnecting] = useState(false);

  const [repoName, setRepoName] = useState(workspaceName ?? "");
  const [repoPrivate, setRepoPrivate] = useState(true);
  const [creatingRepo, setCreatingRepo] = useState(false);

  if (!isOpen) return null;

  const githubAcc = accounts.find((a) => a.provider === "github") ?? null;
  const gitlabAcc = accounts.find((a) => a.provider === "gitlab") ?? null;
  const activeAcc = provider === "github" ? githubAcc : gitlabAcc;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setConnecting(true);
    try {
      const acc = await pyforgeApi.connectGitAccount(provider, token.trim(), baseUrl);
      setToken("");
      await onRefreshAccounts();
      onNotify(`Connected ${acc.provider === "github" ? "GitHub" : "GitLab"} as @${acc.username}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to connect account", true);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async (target: GitProvider) => {
    try {
      await pyforgeApi.disconnectGitAccount(target);
      await onRefreshAccounts();
      onNotify(`Disconnected ${target === "github" ? "GitHub" : "GitLab"} account`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to disconnect", true);
    }
  };

  const handleCreateRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoName.trim()) return;
    setCreatingRepo(true);
    try {
      const res = await pyforgeApi.createRemoteRepo({
        provider,
        name: repoName.trim(),
        private: repoPrivate,
        set_origin: true,
      });
      await onRefreshGit();
      onNotify(
        res.remote_configured
          ? `Created ${res.html_url} and linked 'origin'`
          : `Created ${res.html_url}`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to create repository", true);
    } finally {
      setCreatingRepo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#2B3347] bg-[#151821] shadow-2xl overflow-hidden text-xs text-[#E6E9F0]">
        <div className="px-4 py-3 border-b border-[#252B3B] flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <KeyRound className="h-4 w-4 text-amber-400" />
            <span>GitHub &amp; GitLab Accounts</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(["github", "gitlab"] as const).map((p) => {
              const acc = p === "github" ? githubAcc : gitlabAcc;
              const selected = provider === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    selected
                      ? "border-amber-500/60 bg-amber-500/10"
                      : "border-[#252B3B] bg-[#11141B] hover:border-[#37415C]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <GitProviderIcon
                        provider={p}
                        className={`h-4 w-4 ${p === "github" ? "text-[#E6E9F0]" : "text-orange-400"}`}
                      />
                      <span>{p === "github" ? "GitHub" : "GitLab"}</span>
                    </span>
                    {acc ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <span className="text-[10px] text-[#6F7B94]">Not linked</span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#8B95AB] mt-0.5 truncate">
                    {acc ? `@${acc.username}` : "Click to connect"}
                  </div>
                </button>
              );
            })}
          </div>

          {activeAcc ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-emerald-200 truncate">
                  Connected as @{activeAcc.username}
                </div>
                <div className="text-[11px] text-[#9AA4BA] truncate">{activeAcc.base_url}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleDisconnect(provider)}
                className="flex items-center gap-1 px-2.5 py-1 rounded border border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 shrink-0"
              >
                <Trash2 className="h-3 w-3" />
                Disconnect
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleConnect(e)} className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-[#8B95AB]">
                <span>
                  Paste a {provider === "github" ? "GitHub" : "GitLab"} Personal Access Token (
                  <code>repo</code> / <code>api</code> scope)
                </span>
                <a
                  href={
                    provider === "github"
                      ? "https://github.com/settings/tokens/new?scopes=repo"
                      : "https://gitlab.com/-/user_settings/personal_access_tokens"
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-amber-400 hover:underline"
                >
                  Create Token <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {provider === "gitlab" && (
                <input
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://gitlab.com (optional self-hosted URL)"
                  className="w-full rounded-md border border-[#252B3B] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#E6E9F0] placeholder-[#5F6A82] focus:border-amber-500/60 focus:outline-none"
                />
              )}

              <div className="flex gap-2">
                <input
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder={provider === "github" ? "ghp_..." : "glpat-..."}
                  className="flex-1 rounded-md border border-[#252B3B] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#E6E9F0] placeholder-[#5F6A82] focus:border-amber-500/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={connecting || !token.trim()}
                  className="px-3 py-1.5 rounded-md bg-amber-500 text-black font-semibold hover:bg-amber-400 disabled:opacity-40"
                >
                  {connecting ? "Verifying..." : "Connect"}
                </button>
              </div>
            </form>
          )}

          {activeAcc && (
            <form
              onSubmit={(e) => void handleCreateRepo(e)}
              className="pt-3 border-t border-[#252B3B] space-y-2.5"
            >
              <div className="flex items-center gap-1.5 font-semibold text-[#D5DCEB]">
                <FolderGit2 className="h-3.5 w-3.5 text-amber-400" />
                <span>Create Remote Repository &amp; Link Origin</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={repoName}
                  onChange={(e) => setRepoName(e.target.value)}
                  placeholder="Repository name"
                  className="flex-1 rounded-md border border-[#252B3B] bg-[#0F1115] px-2.5 py-1.5 text-xs text-[#E6E9F0] placeholder-[#5F6A82] focus:border-amber-500/60 focus:outline-none"
                />
                <label className="flex items-center gap-1.5 text-[#C5CDDE] select-none">
                  <input
                    type="checkbox"
                    checked={repoPrivate}
                    onChange={(e) => setRepoPrivate(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Private
                </label>
                <button
                  type="submit"
                  disabled={creatingRepo || !repoName.trim()}
                  className="px-3 py-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 text-amber-300 font-medium hover:bg-amber-500/25 disabled:opacity-40"
                >
                  {creatingRepo ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
