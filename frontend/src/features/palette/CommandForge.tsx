import { Command, FileCode2, FileText, Flame, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export interface ForgeCommand {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  disabled?: boolean;
  run: () => void;
}

export type PaletteMode = "files" | "commands";

interface CommandForgeProps {
  isOpen: boolean;
  mode: PaletteMode;
  files: string[];
  commands: ForgeCommand[];
  onClose: () => void;
  onSelectFile: (path: string) => void;
}

function fuzzyScore(text: string, query: string): number {
  if (!query) return 1;
  const hay = text.toLowerCase();
  const needle = query.toLowerCase();
  const directIdx = hay.indexOf(needle);
  if (directIdx !== -1) {
    return 1000 - directIdx * 2 - text.length * 0.1;
  }
  let score = 0;
  let cursor = 0;
  for (let i = 0; i < needle.length; i += 1) {
    const found = hay.indexOf(needle[i], cursor);
    if (found === -1) return -1;
    score += found === cursor ? 15 : 5;
    cursor = found + 1;
  }
  return score - text.length * 0.05;
}

export function CommandForge({
  isOpen,
  mode,
  files,
  commands,
  onClose,
  onSelectFile,
}: CommandForgeProps) {
  const [input, setInput] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setInput(mode === "commands" ? ">" : "");
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [isOpen, mode]);

  const isCommandMode = input.startsWith(">");
  const filterText = (isCommandMode ? input.slice(1) : input).trim();

  const items = useMemo(() => {
    if (isCommandMode) {
      return commands
        .filter((cmd) => !cmd.disabled)
        .map((cmd) => ({
          kind: "command" as const,
          id: cmd.id,
          title: cmd.label,
          subtitle: cmd.category,
          shortcut: cmd.shortcut,
          score: fuzzyScore(`${cmd.category} ${cmd.label}`, filterText),
          action: () => cmd.run(),
        }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 40);
    }

    return files
      .map((filePath) => {
        const parts = filePath.split("/");
        const name = parts[parts.length - 1] || filePath;
        return {
          kind: "file" as const,
          id: filePath,
          title: name,
          subtitle: filePath,
          shortcut: undefined as string | undefined,
          score: fuzzyScore(filePath, filterText) + (fuzzyScore(name, filterText) > 0 ? 50 : 0),
          action: () => onSelectFile(filePath),
        };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 50);
  }, [isCommandMode, commands, files, filterText, onSelectFile]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [input]);

  if (!isOpen) return null;

  const executeItem = (index: number) => {
    const picked = items[index];
    if (!picked) return;
    onClose();
    picked.action();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/60 backdrop-blur-xs px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-xl border border-[#2D3548] bg-[#151821] shadow-2xl overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[#252B3B] flex items-center gap-2.5">
          {isCommandMode ? (
            <Command className="h-4 w-4 text-amber-400 shrink-0" />
          ) : (
            <Search className="h-4 w-4 text-amber-400 shrink-0" />
          )}
          <input
            ref={inputRef}
            id="command-forge-input"
            name="commandForgeQuery"
            aria-label="Command Forge quick open and commands"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                executeItem(selectedIndex);
              }
            }}
            placeholder="Type a file name to open, or '>' for PyForge commands..."
            className="flex-1 bg-transparent text-sm text-[#E6E9F0] placeholder:text-[#5F6A82] focus:outline-none"
          />
          <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#1E2432] text-[#8B95AB] shrink-0">
            {isCommandMode ? "Commands" : "Files"}
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto py-1">
          {items.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[#6F7B94]">
              {isCommandMode ? "No matching commands." : "No matching workspace files."}
            </div>
          ) : (
            items.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeItem(idx)}
                  className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                    isSelected
                      ? "bg-amber-500/15 text-white"
                      : "text-[#C5CDDE] hover:bg-[#1C202C]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.kind === "command" ? (
                      <Flame className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : item.title.endsWith(".py") ? (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#8B95AB]" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{item.title}</div>
                      <div className="text-[11px] text-[#6F7B94] font-mono-code truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  {item.shortcut && (
                    <kbd className="px-1.5 py-0.5 rounded bg-[#0F1115] border border-[#2B3347] text-[10px] font-mono-code text-[#8B95AB] shrink-0">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-1.5 border-t border-[#252B3B] bg-[#11141B] flex items-center justify-between text-[10px] text-[#6F7B94]">
          <span>↑↓ Navigate · Enter Select · Esc Close</span>
          <span>Prefix with &gt; for commands</span>
        </div>
      </div>
    </div>
  );
}
