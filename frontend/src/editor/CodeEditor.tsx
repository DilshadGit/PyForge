import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { useEffect, useRef } from "react";
import { minimalForgeTheme } from "./forgeTheme";

interface CodeEditorProps {
  filePath: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSave: () => void;
  onRun?: () => void;
  onCursorChange?: (line: number, col: number) => void;
}

function languageForPath(path: string): Extension {
  const lower = path.toLowerCase();
  if (lower.endsWith(".py") || lower.endsWith(".pyi")) {
    return python();
  }
  if (lower.endsWith(".json")) {
    return json();
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return markdown();
  }
  return [];
}

export function CodeEditor({
  filePath,
  value,
  onChange,
  onSave,
  onRun,
  onCursorChange,
}: CodeEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartmentRef = useRef(new Compartment());

  const callbacksRef = useRef({ onChange, onSave, onRun, onCursorChange });
  callbacksRef.current = { onChange, onSave, onRun, onCursorChange };

  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const shortcuts = keymap.of([
      {
        key: "Mod-s",
        preventDefault: true,
        run: () => {
          callbacksRef.current.onSave();
          return true;
        },
      },
      {
        key: "Mod-Enter",
        preventDefault: true,
        run: () => {
          callbacksRef.current.onRun?.();
          return true;
        },
      },
    ]);

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        callbacksRef.current.onChange(update.state.doc.toString());
      }
      if (update.selectionSet || update.docChanged) {
        const pos = update.state.selection.main.head;
        const line = update.state.doc.lineAt(pos);
        callbacksRef.current.onCursorChange?.(line.number, pos - line.from + 1);
      }
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        minimalForgeTheme,
        langCompartmentRef.current.of(languageForPath(filePath)),
        shortcuts,
        updateListener,
      ],
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Recreate editor state cleanly when switching tabs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartmentRef.current.reconfigure(languageForPath(filePath)),
    });
  }, [filePath]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden bg-[#0F1115]" />;
}
