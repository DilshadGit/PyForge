import { Clock, FolderOpen, FolderSearch, X } from "lucide-react";
import { useState } from "react";
import { isTauriRuntime, pickFolderNative } from "../../lib/tauriBridge";
import type { RecentWorkspace } from "../../lib/types";

interface WorkspaceModalProps {
  isOpen: boolean;
  recent: RecentWorkspace[];
  currentPath: string | null;
  onClose: () => void;
  onOpenPath: (path: string) => Promise<void>;
}

export function WorkspaceModal({
  isOpen,
  recent,
  currentPath,
  onClose,
  onOpenPath,
}: WorkspaceModalProps) {
  const [pathInput, setPathInput] = useState(currentPath ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const desktopMode = isTauriRuntime();

  if (!isOpen) return null;

  const submit = async (targetPath: string) => {
    const trimmed = targetPath.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onOpenPath(trimmed);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not open workspace");
    } finally {
      setSubmitting(false);
    }
  };

  const browseNative = async () => {
    try {
      const picked = await pickFolderNative();
      if (picked) {
        setPathInput(picked);
        await submit(picked);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Folder picker failed");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#252B3B] flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#E6E9F0]">
            <FolderOpen className="h-4 w-4 text-amber-400" />
            Open Project Workspace
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#23293A] text-[#8B95AB] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          className="p-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(pathInput);
          }}
        >
          <label htmlFor="workspace-path-input" className="block text-xs text-[#9AA5BE]">
            Absolute path to your Python project folder
          </label>
          <div className="flex gap-2">
            <input
              id="workspace-path-input"
              name="workspacePath"
              type="text"
              autoFocus
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              placeholder="/home/user/projects/my-python-app"
              className="flex-1 rounded-md border border-[#2B3347] bg-[#0F1115] px-3 py-2 text-xs font-mono-code text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none"
            />
            {desktopMode && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void browseNative()}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#2B3347] bg-[#1C202C] hover:border-amber-500/60 text-[#D5DCEB] text-xs font-medium disabled:opacity-40"
              >
                <FolderSearch className="h-3.5 w-3.5 text-amber-400" />
                Browse
              </button>
            )}
            <button
              type="submit"
              disabled={submitting || !pathInput.trim()}
              className="px-4 py-2 rounded-md bg-amber-500 text-[#0F1115] text-xs font-semibold hover:bg-amber-400 disabled:opacity-40"
            >
              {submitting ? "Opening..." : "Open"}
            </button>
          </div>
          {errorMessage && (
            <p className="text-xs text-rose-400" role="alert">
              {errorMessage}
            </p>
          )}
        </form>

        {recent.length > 0 && (
          <div className="border-t border-[#252B3B] px-4 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6F7B94] mb-2">
              <Clock className="h-3 w-3" />
              Recent Workspaces
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {recent.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => void submit(item.path)}
                  className="w-full text-left px-2.5 py-2 rounded-md hover:bg-[#1E2432] transition-colors"
                >
                  <div className="text-xs font-medium text-[#E6E9F0]">{item.name}</div>
                  <div className="text-[11px] font-mono-code text-[#6F7B94] truncate">
                    {item.path}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
