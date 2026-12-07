import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileCode2,
  FileJson,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { FileNode } from "../../lib/types";

interface FileExplorerProps {
  workspaceName: string | null;
  activeFilePath: string | null;
  refreshSignal: number;
  onOpenFile: (path: string) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

function fileIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".py") || lower.endsWith(".pyi")) {
    return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
  }
  if (lower.endsWith(".json") || lower.endsWith(".toml")) {
    return <FileJson className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
  }
  return <FileText className="h-3.5 w-3.5 shrink-0 text-[#8B95AB]" />;
}

export function FileExplorer({
  workspaceName,
  activeFilePath,
  refreshSignal,
  onOpenFile,
  onNotify,
}: FileExplorerProps) {
  const [treeMap, setTreeMap] = useState<Record<string, FileNode[]>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [includeHidden, setIncludeHidden] = useState(false);
  const [loading, setLoading] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    node: FileNode;
  } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [contextMenu]);

  const loadDir = useCallback(
    async (relPath: string, hidden = includeHidden) => {
      const res = await pyforgeApi.getFileTree(relPath, hidden);
      setTreeMap((prev) => ({ ...prev, [relPath]: res.entries }));
    },
    [includeHidden],
  );

  const refreshAll = useCallback(async () => {
    if (!workspaceName) {
      setTreeMap({});
      return;
    }
    setLoading(true);
    try {
      const openDirs = ["", ...Object.keys(expanded).filter((k) => expanded[k])];
      await Promise.all(
        openDirs.map(async (dir) => {
          try {
            await loadDir(dir, includeHidden);
          } catch {
            // Directory might have been deleted externally
          }
        }),
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to load files", true);
    } finally {
      setLoading(false);
    }
  }, [workspaceName, expanded, includeHidden, loadDir, onNotify]);

  useEffect(() => {
    void refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceName, includeHidden, refreshSignal]);

  const toggleDir = async (dirPath: string) => {
    const next = !expanded[dirPath];
    setExpanded((prev) => ({ ...prev, [dirPath]: next }));
    if (next) {
      try {
        await loadDir(dirPath, includeHidden);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : "Failed to open folder", true);
      }
    }
  };

  const handleCreate = async (kind: "create_file" | "create_dir", baseDir = "") => {
    const label = kind === "create_file" ? "New file path (e.g. src/app.py)" : "New folder path";
    const defaultVal = baseDir ? `${baseDir}/` : "";
    const entered = window.prompt(label, defaultVal);
    if (!entered || !entered.trim()) return;
    try {
      const res = await pyforgeApi.fileOp(kind, entered.trim());
      if (baseDir) {
        setExpanded((prev) => ({ ...prev, [baseDir]: true }));
      }
      await refreshAll();
      if (kind === "create_file") {
        onOpenFile(res.path);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Operation failed", true);
    }
  };

  const handleRename = async (node: FileNode) => {
    const nextPath = window.prompt("Rename to:", node.path);
    if (!nextPath || nextPath.trim() === node.path) return;
    try {
      await pyforgeApi.fileOp("rename", node.path, nextPath.trim());
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Rename failed", true);
    }
  };

  const handleDelete = async (node: FileNode) => {
    if (!window.confirm(`Delete '${node.path}'?`)) return;
    try {
      await pyforgeApi.fileOp("delete", node.path);
      await refreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Delete failed", true);
    }
  };

  const renderNodes = (parentPath: string, depth: number) => {
    const entries = treeMap[parentPath] ?? [];
    return entries.map((node) => {
      const isDir = node.kind === "directory";
      const isOpen = !!expanded[node.path];
      const isActive = !isDir && activeFilePath === node.path;

      return (
        <div key={node.path}>
          <div
            style={{ paddingLeft: `${depth * 14 + 10}px` }}
            className={`group flex items-center justify-between pr-2 py-1 text-[13px] cursor-pointer select-none transition-colors ${
              isActive
                ? "bg-amber-500/15 text-amber-200 border-r-2 border-amber-400"
                : "text-[#C5CDDE] hover:bg-[#1C202C] hover:text-white"
            }`}
            onClick={() => (isDir ? void toggleDir(node.path) : onOpenFile(node.path))}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setContextMenu({ x: e.clientX, y: e.clientY, node });
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {isDir ? (
                <>
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#6F7B94]" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#6F7B94]" />
                  )}
                  {isOpen ? (
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-400/80" />
                  ) : (
                    <Folder className="h-3.5 w-3.5 shrink-0 text-[#7E8AA3]" />
                  )}
                </>
              ) : (
                <>
                  <span className="w-3.5 shrink-0" />
                  {fileIcon(node.name)}
                </>
              )}
              <span className="truncate">{node.name}</span>
            </div>

            <div className="hidden group-hover:flex items-center gap-1 shrink-0">
              <button
                type="button"
                title="Rename"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleRename(node);
                }}
                className="p-0.5 rounded hover:bg-[#2A3142] text-[#8B95AB] hover:text-white"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                title="Delete"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDelete(node);
                }}
                className="p-0.5 rounded hover:bg-rose-500/20 text-[#8B95AB] hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          {isDir && isOpen && renderNodes(node.path, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside className="w-64 shrink-0 border-r border-[#252B3B] bg-[#13161E] flex flex-col select-none">
      <div className="h-9 px-3 border-b border-[#252B3B] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B95AB] truncate">
          {workspaceName ?? "Explorer"}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!workspaceName}
            title="New File"
            onClick={() => void handleCreate("create_file")}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-amber-300 disabled:opacity-40"
          >
            <FilePlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!workspaceName}
            title="New Folder"
            onClick={() => void handleCreate("create_dir")}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-amber-300 disabled:opacity-40"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!workspaceName}
            title={includeHidden ? "Hide hidden files" : "Show hidden files"}
            onClick={() => setIncludeHidden((v) => !v)}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white disabled:opacity-40"
          >
            {includeHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            disabled={!workspaceName || loading}
            title="Refresh Explorer"
            onClick={() => void refreshAll()}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {!workspaceName ? (
          <div className="px-4 py-6 text-xs text-[#6F7B94] leading-relaxed">
            No workspace open. Click <span className="text-amber-400">Open Folder</span> in the top
            bar to load a Python project.
          </div>
        ) : (treeMap[""] ?? []).length === 0 ? (
          <div className="px-4 py-6 text-xs text-[#6F7B94]">Directory is empty.</div>
        ) : (
          renderNodes("", 0)
        )}
      </div>

      {contextMenu && (
        <div
          ref={contextMenuRef}
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-44 rounded-lg border border-[#2B3347] bg-[#171B25] shadow-xl py-1 text-xs text-[#D5DCEB]"
        >
          {contextMenu.node.kind === "directory" ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const dir = contextMenu.node.path;
                  setContextMenu(null);
                  void handleCreate("create_file", dir);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838]"
              >
                <FilePlus className="h-3.5 w-3.5 text-amber-400" />
                <span>New File Here...</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const dir = contextMenu.node.path;
                  setContextMenu(null);
                  void handleCreate("create_dir", dir);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
                <span>New Folder Here...</span>
              </button>
              <div className="my-1 border-t border-[#252B3B]" />
            </>
          ) : (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const filePath = contextMenu.node.path;
                setContextMenu(null);
                onOpenFile(filePath);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838]"
            >
              <FileText className="h-3.5 w-3.5 text-[#8B95AB]" />
              <span>Open</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.node;
              setContextMenu(null);
              void handleRename(target);
            }}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[#222838]"
          >
            <Pencil className="h-3.5 w-3.5 text-[#8B95AB]" />
            <span>Rename...</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.node;
              setContextMenu(null);
              void handleDelete(target);
            }}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-300 hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete...</span>
          </button>
        </div>
      )}
    </aside>
  );
}
