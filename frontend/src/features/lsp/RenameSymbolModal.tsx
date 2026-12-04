import { Pencil, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface RenameSymbolModalProps {
  isOpen: boolean;
  initialName: string;
  filePath: string;
  line: number;
  col: number;
  submitting: boolean;
  onSubmit: (newName: string) => void;
  onClose: () => void;
}

export function RenameSymbolModal({
  isOpen,
  initialName,
  filePath,
  line,
  col,
  submitting,
  onSubmit,
  onClose,
}: RenameSymbolModalProps) {
  const [value, setValue] = useState(initialName);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValue(initialName);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialName]);

  if (!isOpen) return null;

  const trimmed = value.trim();
  const canSubmit = !submitting && trimmed.length > 0 && trimmed !== initialName;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-start justify-center pt-24 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#2A3244] bg-[#151821] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="px-4 py-3 border-b border-[#252B3B] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Pencil className="w-3.5 h-3.5 text-amber-400" />
            <span>Rename Symbol</span>
            <span className="text-[11px] font-normal text-slate-400 font-mono">
              {filePath}:{line}:{col}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#1E2432]"
            aria-label="Close Rename Symbol"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1.5">
              New identifier name
            </label>
            <input
              ref={inputRef}
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={submitting}
              placeholder="Enter new symbol name"
              className="w-full px-3 py-2 rounded-lg bg-[#0F1115] border border-[#2A3244] focus:border-amber-500/70 focus:outline-none text-sm font-mono text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-[#1E2432] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-amber-500 text-[#0F1115] hover:bg-amber-400 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              {submitting ? "Renaming…" : "Rename"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
