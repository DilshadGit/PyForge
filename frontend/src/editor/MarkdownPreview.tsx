import { BookOpen, X } from "lucide-react";
import { Fragment, type ReactNode } from "react";

interface MarkdownPreviewProps {
  filePath: string;
  content: string;
  onOpenRelativeFile?: (targetPath: string) => void;
  onClose: () => void;
}

function resolveRelativePath(currentFilePath: string, href: string): string {
  const cleanHref = href.split("#")[0].split("?")[0];
  if (!cleanHref) return "";
  if (cleanHref.startsWith("/")) return cleanHref.slice(1);
  const parts = currentFilePath.split("/");
  parts.pop(); // remove filename
  for (const seg of cleanHref.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.join("/");
}

function renderInline(
  text: string,
  filePath: string,
  onOpenRelativeFile?: (targetPath: string) => void,
): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern =
    /(`[^`]+`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const key = `inline-${keyIdx++}`;
    if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push(
        <code
          key={key}
          className="px-1 py-0.5 rounded bg-[#1A1F2B] border border-[#252B3B] font-mono-code text-[0.9em] text-amber-200"
        >
          {raw.slice(1, -1)}
        </code>,
      );
    } else if (raw.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(raw);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        const isExternal = /^https?:\/\//i.test(href);
        if (isExternal) {
          tokens.push(
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-amber-400 hover:underline"
            >
              {label}
            </a>,
          );
        } else {
          tokens.push(
            <button
              key={key}
              type="button"
              onClick={() => {
                const resolved = resolveRelativePath(filePath, href);
                if (resolved) onOpenRelativeFile?.(resolved);
              }}
              className="text-amber-400 hover:underline text-left"
            >
              {label}
            </button>,
          );
        }
      } else {
        tokens.push(raw);
      }
    } else if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push(
        <strong key={key} className="font-semibold text-white">
          {raw.slice(2, -2)}
        </strong>,
      );
    } else if (raw.startsWith("~~") && raw.endsWith("~~")) {
      tokens.push(
        <del key={key} className="text-[#6F7B94]">
          {raw.slice(2, -2)}
        </del>,
      );
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      tokens.push(
        <em key={key} className="italic text-[#D5DCEB]">
          {raw.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function MarkdownPreview({
  filePath,
  content,
  onOpenRelativeFile,
  onClose,
}: MarkdownPreviewProps) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (/^\s*```/.test(line)) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-3 rounded-lg border border-[#252B3B] bg-[#141720] overflow-x-auto"
        >
          {lang && (
            <div className="px-3 py-1 border-b border-[#252B3B] text-[10px] font-mono-code uppercase text-[#6F7B94]">
              {lang}
            </div>
          )}
          <pre className="p-3 text-xs font-mono-code text-[#E6E9F0] leading-relaxed">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<hr key={`hr-${i}`} className="my-4 border-[#252B3B]" />);
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const sizeCls =
        level === 1
          ? "text-xl font-bold text-white mt-4 mb-2 pb-1 border-b border-[#252B3B]"
          : level === 2
            ? "text-lg font-semibold text-white mt-4 mb-2"
            : level === 3
              ? "text-base font-semibold text-amber-300 mt-3 mb-1.5"
              : "text-sm font-semibold text-[#E6E9F0] mt-2.5 mb-1";
      blocks.push(
        <div key={`h-${i}`} role="heading" aria-level={level} className={sizeCls}>
          {renderInline(text, filePath, onOpenRelativeFile)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Markdown table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(lines[i + 1])
    ) {
      const splitRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-3 overflow-x-auto rounded-lg border border-[#252B3B]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#151821] text-[#E6E9F0]">
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi} className="px-3 py-2 border-b border-[#252B3B] font-semibold">
                    {renderInline(h, filePath, onOpenRelativeFile)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-[#1D2230] last:border-b-0">
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-3 py-1.5 text-[#C5CDDE]">
                      {renderInline(cell, filePath, onOpenRelativeFile)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-2.5 border-l-2 border-amber-400/70 bg-amber-500/5 px-3 py-2 text-xs text-[#C5CDDE] rounded-r"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi} className="leading-relaxed">
              {renderInline(ql, filePath, onOpenRelativeFile)}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Unordered or task list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: { checked: boolean | null; text: string }[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const rawItem = lines[i].replace(/^\s*[-*+]\s+/, "");
        const taskMatch = /^\[([ xX])\]\s+(.+)$/.exec(rawItem);
        if (taskMatch) {
          items.push({ checked: taskMatch[1].toLowerCase() === "x", text: taskMatch[2] });
        } else {
          items.push({ checked: null, text: rawItem });
        }
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2 space-y-1 pl-5 list-disc text-xs text-[#D5DCEB]">
          {items.map((item, idx) => (
            <li key={idx} className={item.checked !== null ? "list-none -ml-4 flex items-start gap-2" : ""}>
              {item.checked !== null && (
                <input
                  type="checkbox"
                  readOnly
                  checked={item.checked}
                  className="mt-0.5 accent-amber-500"
                />
              )}
              <span>{renderInline(item.text, filePath, onOpenRelativeFile)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-2 space-y-1 pl-5 list-decimal text-xs text-[#D5DCEB]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, filePath, onOpenRelativeFile)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Blank line
    if (line.trim() === "") {
      i += 1;
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,6}\s|```|\s*[-*+]\s|\s*\d+\.\s|\s*>|\s*([-*_])\1{2,}\s*$)/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="my-2 text-xs text-[#D5DCEB] leading-relaxed">
        {paraLines.map((pl, pi) => (
          <Fragment key={pi}>
            {pi > 0 && " "}
            {renderInline(pl, filePath, onOpenRelativeFile)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return (
    <section className="flex-1 min-w-0 min-h-0 border-l border-[#252B3B] bg-[#0F1115] flex flex-col">
      <div className="h-8 shrink-0 px-3 border-b border-[#252B3B] bg-[#13161E] flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 text-[#9AA5BE] truncate">
          <BookOpen className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span className="font-medium text-[#E6E9F0]">Preview:</span>
          <span className="font-mono-code truncate">{filePath}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          title="Close Markdown Preview (Ctrl+Shift+V)"
          className="p-1 rounded hover:bg-[#222838] text-[#8B95AB] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-4">{blocks}</div>
    </section>
  );
}
