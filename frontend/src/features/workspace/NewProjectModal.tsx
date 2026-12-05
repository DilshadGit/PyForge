import { FolderPlus, FolderSearch, GitBranch, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import { isTauriRuntime, pickFolderNative } from "../../lib/tauriBridge";
import type {
  ProjectFrameworkId,
  ProjectTemplateInfo,
  WorkspaceCreateResponse,
} from "../../lib/types";

interface NewProjectModalProps {
  isOpen: boolean;
  defaultParentDir?: string | null;
  onClose: () => void;
  onCreated: (res: WorkspaceCreateResponse, entryFile: string) => Promise<void>;
}

const FALLBACK_TEMPLATES: ProjectTemplateInfo[] = [
  {
    id: "python",
    name: "Plain Python",
    description: "Clean Python starter with pytest ready to run.",
    packages: ["pytest"],
    entry_file: "main.py",
  },
  {
    id: "fastapi",
    name: "FastAPI",
    description: "Modern async REST API with Uvicorn and TestClient tests.",
    packages: ["fastapi", "uvicorn", "httpx", "pytest"],
    entry_file: "main.py",
  },
  {
    id: "flask",
    name: "Flask",
    description: "Lightweight Flask web app with starter route and pytest.",
    packages: ["flask", "pytest"],
    entry_file: "app.py",
  },
  {
    id: "django",
    name: "Django",
    description: "Django web project skeleton with manage.py and settings.",
    packages: ["django", "pytest"],
    entry_file: "manage.py",
  },
  {
    id: "typer",
    name: "CLI (Typer)",
    description: "Typed command-line application built with Typer.",
    packages: ["typer", "pytest"],
    entry_file: "cli.py",
  },
  {
    id: "datascience",
    name: "Data Science (Lab)",
    description: "Interactive # %% cell notebook script with NumPy & Pandas.",
    packages: ["numpy", "pandas", "pytest"],
    entry_file: "analysis.py",
  },
];

export function NewProjectModal({
  isOpen,
  defaultParentDir = null,
  onClose,
  onCreated,
}: NewProjectModalProps) {
  const [templates, setTemplates] = useState<ProjectTemplateInfo[]>(FALLBACK_TEMPLATES);
  const [name, setName] = useState("my_python_app");
  const [parentDir, setParentDir] = useState(defaultParentDir ?? "");
  const [framework, setFramework] = useState<ProjectFrameworkId>("python");
  const [createVenv, setCreateVenv] = useState(true);
  const [upgradePip, setUpgradePip] = useState(true);
  const [installDeps, setInstallDeps] = useState(true);
  const [createReadme, setCreateReadme] = useState(true);
  const [createGitignore, setCreateGitignore] = useState(true);
  const [initGit, setInitGit] = useState(true);
  const [createGithubRepo, setCreateGithubRepo] = useState(false);
  const [githubPrivate, setGithubPrivate] = useState(true);
  const [githubRemoteUrl, setGithubRemoteUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const desktopMode = isTauriRuntime();

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    if (defaultParentDir && !parentDir) {
      setParentDir(defaultParentDir);
    }
    void pyforgeApi
      .listProjectTemplates()
      .then((items) => {
        if (items.length > 0) setTemplates(items);
      })
      .catch(() => {
        // Keep fallback templates if backend is still starting
      });
  }, [defaultParentDir, isOpen, parentDir]);

  if (!isOpen) return null;

  const selectedTemplate = templates.find((t) => t.id === framework) ?? templates[0];

  const browseParent = async () => {
    try {
      const picked = await pickFolderNative();
      if (picked) setParentDir(picked);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Folder picker failed");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !parentDir.trim() || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await pyforgeApi.createWorkspace({
        parent_dir: parentDir.trim(),
        name: name.trim(),
        framework,
        create_venv: createVenv,
        upgrade_pip: createVenv && upgradePip,
        install_framework_deps: createVenv && installDeps,
        create_readme: createReadme,
        create_gitignore: createGitignore,
        init_git: initGit,
        create_github_repo: initGit && createGithubRepo,
        github_private: githubPrivate,
        github_remote_url: initGit && githubRemoteUrl.trim() ? githubRemoteUrl.trim() : null,
      });
      await onCreated(res, selectedTemplate.entry_file);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-xl border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-4 py-3 border-b border-[#252B3B] flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#E6E9F0]">
            <FolderPlus className="h-4 w-4 text-amber-400" />
            New Python Project Wizard
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-1 rounded hover:bg-[#23293A] text-[#8B95AB] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-4 overflow-y-auto text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-project-name" className="block text-[#9AA5BE] mb-1">
                Project Name
              </label>
              <input
                id="new-project-name"
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="my_python_app"
                className="w-full rounded-md border border-[#2B3347] bg-[#0F1115] px-3 py-2 font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="new-project-parent" className="block text-[#9AA5BE] mb-1">
                Parent Folder
              </label>
              <div className="flex gap-1.5">
                <input
                  id="new-project-parent"
                  type="text"
                  value={parentDir}
                  onChange={(e) => setParentDir(e.target.value)}
                  placeholder="/home/user/PycharmProjects"
                  className="flex-1 min-w-0 rounded-md border border-[#2B3347] bg-[#0F1115] px-3 py-2 font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                />
                {desktopMode && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void browseParent()}
                    className="px-2.5 py-2 rounded-md border border-[#2B3347] bg-[#1C202C] hover:border-amber-500/60 text-[#D5DCEB]"
                    title="Browse Parent Folder"
                  >
                    <FolderSearch className="h-3.5 w-3.5 text-amber-400" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[#9AA5BE] mb-1.5 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Python Framework Template
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {templates.map((tpl) => {
                const active = tpl.id === framework;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setFramework(tpl.id)}
                    className={`text-left rounded-lg border p-2.5 transition-colors ${
                      active
                        ? "border-amber-500/70 bg-amber-500/10"
                        : "border-[#252B3B] bg-[#0F1115] hover:border-[#3A445E]"
                    }`}
                  >
                    <div className="font-semibold text-[#E6E9F0]">{tpl.name}</div>
                    <div className="text-[10px] text-[#8B95AB] mt-0.5 line-clamp-2">
                      {tpl.description}
                    </div>
                    <div className="text-[10px] font-mono-code text-amber-300/80 mt-1 truncate">
                      {tpl.packages.join(", ")}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#252B3B] bg-[#0F1115] p-3">
            <div className="space-y-2">
              <div className="font-semibold text-[#D5DCEB]">Environment &amp; Files</div>
              <label className="flex items-center gap-2 text-[#B8C2D6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createVenv}
                  onChange={(e) => setCreateVenv(e.target.checked)}
                  className="accent-amber-500"
                />
                Auto-create <code className="text-amber-300">.venv</code>
              </label>
              <label className="flex items-center gap-2 text-[#B8C2D6] cursor-pointer pl-4">
                <input
                  type="checkbox"
                  disabled={!createVenv}
                  checked={createVenv && upgradePip}
                  onChange={(e) => setUpgradePip(e.target.checked)}
                  className="accent-amber-500"
                />
                Upgrade <code className="text-amber-300">pip</code> to latest
              </label>
              <label className="flex items-center gap-2 text-[#B8C2D6] cursor-pointer pl-4">
                <input
                  type="checkbox"
                  disabled={!createVenv}
                  checked={createVenv && installDeps}
                  onChange={(e) => setInstallDeps(e.target.checked)}
                  className="accent-amber-500"
                />
                Install framework packages ({selectedTemplate.packages.length})
              </label>
              <label className="flex items-center gap-2 text-[#B8C2D6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createReadme}
                  onChange={(e) => setCreateReadme(e.target.checked)}
                  className="accent-amber-500"
                />
                Generate <code className="text-amber-300">README.md</code>
              </label>
              <label className="flex items-center gap-2 text-[#B8C2D6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createGitignore}
                  onChange={(e) => setCreateGitignore(e.target.checked)}
                  className="accent-amber-500"
                />
                Generate Python <code className="text-amber-300">.gitignore</code>
              </label>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[#D5DCEB] flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-amber-400" />
                Git &amp; GitHub
              </div>
              <label className="flex items-center gap-2 text-[#B8C2D6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={initGit}
                  onChange={(e) => setInitGit(e.target.checked)}
                  className="accent-amber-500"
                />
                Initialize Git &amp; initial commit
              </label>
              <label className="flex items-center gap-2 text-[#B8C2D6] cursor-pointer pl-4">
                <input
                  type="checkbox"
                  disabled={!initGit}
                  checked={initGit && createGithubRepo}
                  onChange={(e) => setCreateGithubRepo(e.target.checked)}
                  className="accent-amber-500"
                />
                Create GitHub repo via <code className="text-amber-300">gh</code> CLI
              </label>
              {initGit && createGithubRepo && (
                <label className="flex items-center gap-2 text-[#9AA5BE] cursor-pointer pl-8">
                  <input
                    type="checkbox"
                    checked={githubPrivate}
                    onChange={(e) => setGithubPrivate(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Private GitHub repository
                </label>
              )}
              {initGit && !createGithubRepo && (
                <input
                  type="text"
                  value={githubRemoteUrl}
                  onChange={(e) => setGithubRemoteUrl(e.target.value)}
                  placeholder="Optional origin URL (https://github.com/user/repo.git)"
                  className="w-full rounded border border-[#2B3347] bg-[#151821] px-2.5 py-1.5 text-[11px] font-mono-code text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none"
                />
              )}
            </div>
          </div>

          {errorMessage && (
            <p className="text-xs text-rose-400" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-3 py-2 rounded-md border border-[#2B3347] bg-[#1C202C] text-[#C5CDDE] hover:border-[#3D4763] disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim() || !parentDir.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-amber-500 text-[#0F1115] font-semibold hover:bg-amber-400 disabled:opacity-40"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? "Creating Project..." : "Create Project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
