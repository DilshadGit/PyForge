import { ChevronRight, FileCode2, Hash } from "lucide-react";

interface EditorBreadcrumbsProps {
  filePath: string;
  content: string;
  cursorLine: number;
  onOpenGoToLine: () => void;
}

export function extractPythonSymbolTrail(content: string, cursorLine: number): string[] {
  const lines = content.split(/\r?\n/);
  const limit = Math.min(Math.max(1, cursorLine), lines.length);
  const stack: Array<{ indent: number; label: string }> = [];

  for (let i = 0; i < limit; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const indent = raw.length - raw.trimStart().length;
    const match = /^(?:async\s+)?(class|def)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(trimmed);
    if (match) {
      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }
      const kind = match[1] === "class" ? "class" : "def";
      stack.push({ indent, label: `${kind} ${match[2]}` });
    } else if (indent === 0 && !trimmed.startsWith("@")) {
      // Top-level non-definition statement exits previous top-level block
      stack.length = 0;
    }
  }

  return stack.map((item) => item.label);
}

export function EditorBreadcrumbs({
  filePath,
  content,
  cursorLine,
  onOpenGoToLine,
}: EditorBreadcrumbsProps) {
  const segments = filePath.split("/").filter(Boolean);
  const isPython = /\.(py|pyi)$/i.test(filePath);
  const symbols = isPython ? extractPythonSymbolTrail(content, cursorLine) : [];

  return (
    <div className="h-7 shrink-0 px-3 border-b border-[#1E2432] bg-[#0F1115] flex items-center justify-between gap-2 text-[11px] select-none">
      <div className="flex items-center gap-1 min-w-0 overflow-x-auto text-[#8B95AB]">
        <FileCode2 className="h-3.5 w-3.5 text-amber-400/80 shrink-0" />
        {segments.map((seg, idx) => (
          <span key={`${seg}-${idx}`} className="flex items-center gap-1 shrink-0">
            {idx > 0 && <ChevronRight className="h-3 w-3 text-[#525C73]" />}
            <span
              className={
                idx === segments.length - 1 ? "text-[#E6E9F0] font-medium" : "text-[#8B95AB]"
              }
            >
              {seg}
            </span>
          </span>
        ))}
        {symbols.map((sym, idx) => (
          <span key={`${sym}-${idx}`} className="flex items-center gap-1 shrink-0">
            <ChevronRight className="h-3 w-3 text-[#525C73]" />
            <span className="font-mono-code text-amber-300/90">{sym}</span>
          </span>
        ))}
      </div>

      <button
        type="button"
        onClick={onOpenGoToLine}
        title="Go to Line (Ctrl+G)"
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[#1C202C] text-[10px] font-mono-code text-[#8B95AB] hover:text-amber-300 shrink-0"
      >
        <Hash className="h-3 w-3" />
        Ln {cursorLine}
      </button>
    </div>
  );
}
