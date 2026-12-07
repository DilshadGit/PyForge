import { type Extension, RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, hoverTooltip } from "@codemirror/view";
import type { LintDiagnostic } from "../lib/types";

interface MappedDiagnostic {
  from: number;
  to: number;
  diag: LintDiagnostic;
}

export const setRuffDiagnosticsEffect = StateEffect.define<LintDiagnostic[]>();

function mapDiagnostics(viewStateDoc: EditorView["state"]["doc"], items: LintDiagnostic[]): MappedDiagnostic[] {
  const mapped: MappedDiagnostic[] = [];
  const lineCount = viewStateDoc.lines;

  for (const diag of items) {
    const startLineNum = Math.min(Math.max(1, diag.line), lineCount);
    const endLineNum = Math.min(Math.max(startLineNum, diag.end_line), lineCount);
    const startLine = viewStateDoc.line(startLineNum);
    const endLine = viewStateDoc.line(endLineNum);

    const from = Math.min(startLine.from + Math.max(0, diag.col - 1), startLine.to);
    let to = Math.min(endLine.from + Math.max(0, diag.end_col - 1), endLine.to);
    if (to <= from) {
      to = Math.min(from + 1, viewStateDoc.length);
    }
    if (from < to) {
      mapped.push({ from, to, diag });
    }
  }

  mapped.sort((a, b) => a.from - b.from || a.to - b.to);
  return mapped;
}

const ruffDiagnosticsField = StateField.define<{
  items: MappedDiagnostic[];
  decorations: DecorationSet;
}>({
  create() {
    return { items: [], decorations: Decoration.none };
  },
  update(value, tr) {
    let nextItems = value.items;
    let changed = false;

    if (tr.docChanged && nextItems.length > 0) {
      nextItems = nextItems
        .map((item) => ({
          ...item,
          from: tr.changes.mapPos(item.from, 1),
          to: tr.changes.mapPos(item.to, -1),
        }))
        .filter((item) => item.from < item.to);
      changed = true;
    }

    for (const effect of tr.effects) {
      if (effect.is(setRuffDiagnosticsEffect)) {
        nextItems = mapDiagnostics(tr.state.doc, effect.value);
        changed = true;
      }
    }

    if (!changed) {
      return value;
    }

    const builder = new RangeSetBuilder<Decoration>();
    for (const item of nextItems) {
      const cls =
        item.diag.severity === "error" ? "cm-forge-diag-error" : "cm-forge-diag-warning";
      builder.add(item.from, item.to, Decoration.mark({ class: cls }));
    }
    return { items: nextItems, decorations: builder.finish() };
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
});

function createRuffHoverTooltip(onQuickFix?: () => void) {
  return hoverTooltip(
    (view, pos) => {
      const { items } = view.state.field(ruffDiagnosticsField);
      const matching = items.filter((item) => pos >= item.from && pos <= item.to);
      if (matching.length === 0) return null;

      return {
        pos: matching[0].from,
        end: matching[0].to,
        above: true,
        create() {
          const dom = document.createElement("div");
          dom.className = "cm-forge-diag-tooltip";
          for (const { diag } of matching) {
            const row = document.createElement("div");
            row.className = "cm-forge-diag-row";

            const badge = document.createElement("span");
            badge.className =
              diag.severity === "error" ? "cm-forge-diag-badge-err" : "cm-forge-diag-badge-warn";
            badge.textContent = diag.code;

            const msg = document.createElement("span");
            msg.textContent = diag.message;

            row.appendChild(badge);
            row.appendChild(msg);

            if (diag.fixable && onQuickFix) {
              const fixBtn = document.createElement("button");
              fixBtn.type = "button";
              fixBtn.textContent = "💡 Quick Fix";
              fixBtn.style.marginLeft = "8px";
              fixBtn.style.padding = "1px 6px";
              fixBtn.style.borderRadius = "4px";
              fixBtn.style.background = "rgba(245, 158, 11, 0.2)";
              fixBtn.style.color = "#FCD34D";
              fixBtn.style.fontSize = "10px";
              fixBtn.style.cursor = "pointer";
              fixBtn.onclick = () => onQuickFix();
              row.appendChild(fixBtn);
            }

            dom.appendChild(row);
          }
          return { dom };
        },
      };
    },
    { hideOnChange: true },
  );
}

export function createRuffDiagnosticsExtension(onQuickFix?: () => void): Extension {
  return [ruffDiagnosticsField, createRuffHoverTooltip(onQuickFix)];
}

export const ruffDiagnosticsExtension: Extension = createRuffDiagnosticsExtension();
