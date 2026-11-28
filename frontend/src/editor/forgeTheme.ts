import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

const minimalForgeEditorTheme = EditorView.theme(
  {
    "&": {
      color: "#E6E9F0",
      backgroundColor: "#0F1115",
    },
    ".cm-content": {
      caretColor: "#F59E0B",
      padding: "12px 0",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "#F59E0B",
      borderLeftWidth: "2px",
    },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
      {
        backgroundColor: "rgba(245, 158, 11, 0.22)",
      },
    ".cm-panels": {
      backgroundColor: "#151821",
      color: "#E6E9F0",
      borderTop: "1px solid #252B3B",
    },
    ".cm-panels.cm-panels-top": {
      borderBottom: "1px solid #252B3B",
    },
    ".cm-searchMatch": {
      backgroundColor: "rgba(245, 158, 11, 0.25)",
      outline: "1px solid rgba(245, 158, 11, 0.6)",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255, 255, 255, 0.03)",
    },
    ".cm-selectionMatch": {
      backgroundColor: "rgba(245, 158, 11, 0.14)",
    },
    ".cm-matchingBracket, .cm-nonmatchingBracket": {
      backgroundColor: "rgba(245, 158, 11, 0.22)",
      outline: "1px solid rgba(245, 158, 11, 0.55)",
    },
    ".cm-gutters": {
      backgroundColor: "#0F1115",
      color: "#525C73",
      borderRight: "1px solid #1E2432",
      paddingRight: "6px",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "rgba(255, 255, 255, 0.03)",
      color: "#F59E0B",
    },
    ".cm-foldPlaceholder": {
      backgroundColor: "#1C202C",
      border: "1px solid #2D3548",
      color: "#9AA5BE",
    },
    ".cm-tooltip": {
      border: "1px solid #252B3B",
      backgroundColor: "#151821",
      color: "#E6E9F0",
    },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
      backgroundColor: "rgba(245, 158, 11, 0.2)",
      color: "#FEF3C7",
    },
  },
  { dark: true },
);

const minimalForgeHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.moduleKeyword], color: "#F59E0B" },
  { tag: [t.name, t.deleted, t.character, t.macroName], color: "#E6E9F0" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "#60A5FA" },
  { tag: [t.className, t.typeName, t.namespace], color: "#FBBF24" },
  { tag: [t.propertyName], color: "#93C5FD" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "#FB923C" },
  { tag: [t.string, t.special(t.string)], color: "#6EE7B7" },
  { tag: [t.regexp, t.escape], color: "#34D399" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "#64708A", fontStyle: "italic" },
  { tag: [t.operator, t.punctuation], color: "#94A3B8" },
  { tag: [t.meta, t.annotation], color: "#C084FC" },
  { tag: [t.invalid], color: "#F87171" },
]);

export const minimalForgeTheme: Extension = [
  minimalForgeEditorTheme,
  syntaxHighlighting(minimalForgeHighlightStyle),
];
