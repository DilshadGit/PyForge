import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import type { GitBlameLine } from "../lib/types";

export const setGitBlameEffect = StateEffect.define<GitBlameLine[]>();

function formatRelativeTime(unixSec: number): string {
  if (!unixSec) return "";
  const diffSec = Math.max(0, Math.floor(Date.now() / 1000) - unixSec);
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

class BlameWidget extends WidgetType {
  constructor(private readonly text: string) {
    super();
  }

  eq(other: BlameWidget): boolean {
    return other.text === this.text;
  }

  toDOM(): HTMLElement {
    const span = document.createElement("span");
    span.className = "cm-git-blame-inline";
    span.textContent = `   ${this.text}`;
    span.style.color = "#5F6A82";
    span.style.opacity = "0.75";
    span.style.fontSize = "0.88em";
    span.style.fontStyle = "italic";
    span.style.pointerEvents = "none";
    span.style.userSelect = "none";
    return span;
  }
}

const blameDataField = StateField.define<Map<number, GitBlameLine>>({
  create: () => new Map(),
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setGitBlameEffect)) {
        const next = new Map<number, GitBlameLine>();
        for (const item of effect.value) {
          next.set(item.line, item);
        }
        return next;
      }
    }
    return value;
  },
});

const blameDecorationField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decos, tr) {
    const hasBlameEffect = tr.effects.some((e) => e.is(setGitBlameEffect));
    if (!tr.selection && !tr.docChanged && !hasBlameEffect) {
      return decos;
    }

    const blameMap = tr.state.field(blameDataField);
    if (blameMap.size === 0) return Decoration.none;

    const head = tr.state.selection.main.head;
    const line = tr.state.doc.lineAt(head);
    const info = blameMap.get(line.number);
    if (!info) return Decoration.none;

    const when = info.short_sha === "working" ? "" : formatRelativeTime(info.author_time);
    const summary =
      info.summary.length > 52 ? `${info.summary.slice(0, 49)}...` : info.summary;
    const label = [info.author, when, summary].filter(Boolean).join(" · ");

    return Decoration.set([
      Decoration.widget({
        widget: new BlameWidget(label),
        side: 1,
      }).range(line.to),
    ]);
  },
  provide: (field) => EditorView.decorations.from(field),
});

export const gitBlameExtension = [blameDataField, blameDecorationField];
