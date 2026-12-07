import { BookOpen, X } from "lucide-react";
import { useEffect, useState } from "react";
import pyforgeBookMd from "../../../../docs/PyForge.md?raw";
import userGuideMd from "../../../../docs/user-guide.md?raw";
import { MarkdownPreview } from "../../editor/MarkdownPreview";

export type BuiltinDocId = "pyforge-book" | "user-guide";

interface DocsBookModalProps {
  isOpen: boolean;
  initialDoc?: BuiltinDocId;
  onClose: () => void;
}

export function DocsBookModal({
  isOpen,
  initialDoc = "pyforge-book",
  onClose,
}: DocsBookModalProps) {
  const [activeDoc, setActiveDoc] = useState<BuiltinDocId>(initialDoc);

  useEffect(() => {
    if (isOpen) setActiveDoc(initialDoc);
  }, [isOpen, initialDoc]);

  if (!isOpen) return null;

  const content = activeDoc === "pyforge-book" ? pyforgeBookMd : userGuideMd;
  const filePath = activeDoc === "pyforge-book" ? "docs/PyForge.md" : "docs/user-guide.md";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[85vh] rounded-lg border border-[#2B3347] bg-[#0F1115] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 border-b border-[#252B3B] bg-[#13161E] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-amber-400" />
            <span className="text-xs font-semibold text-[#E6E9F0]">
              PyForge Built-in Documentation
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveDoc("pyforge-book")}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                activeDoc === "pyforge-book"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "text-[#8B95AB] hover:text-white hover:bg-[#1C202C]"
              }`}
            >
              Engineering Book (PyForge.md)
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc("user-guide")}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                activeDoc === "user-guide"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "text-[#8B95AB] hover:text-white hover:bg-[#1C202C]"
              }`}
            >
              User Guide
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Documentation"
              className="ml-2 p-1 rounded text-[#6F7B94] hover:text-white hover:bg-[#1C202C]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col">
          <MarkdownPreview
            content={content}
            filePath={filePath}
            onClose={onClose}
            onOpenRelativeFile={(target) => {
              if (target.endsWith("user-guide.md")) {
                setActiveDoc("user-guide");
              } else if (target.endsWith("PyForge.md")) {
                setActiveDoc("pyforge-book");
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
