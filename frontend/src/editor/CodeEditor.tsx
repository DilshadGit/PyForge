import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { useEffect, useRef } from "react";
import type { LspDefinitionTarget, PythonLspClient } from "../lib/lspClient";
import type { LintDiagnostic } from "../lib/types";
import {
  createDebugGutterExtension,
  setActiveDebugLineEffect,
  setBreakpointsEffect,
} from "./debugGutter";
import { minimalForgeTheme } from "./forgeTheme";
import { createPythonLspExtension } from "./pythonLspExtension";
import { ruffDiagnosticsExtension, setRuffDiagnosticsEffect } from "./ruffDiagnostics";

export interface EditorJumpTarget {
  line: number;
  col: number;
  seq: number;
}

interface CodeEditorProps {
  filePath: string;
  value: string;
  diagnostics?: LintDiagnostic[];
  breakpoints?: number[];
  activeDebugLine?: number | null;
  jumpTarget?: EditorJumpTarget | null;
  lspClient?: PythonLspClient | null;
  onToggleBreakpoint?: (line: number) => void;
  onNavigateDefinition?: (target: LspDefinitionTarget) => void;
  onChange: (nextValue: string) => void;
  onSave: () => void;
  onRun?: () => void;
  onCursorChange?: (line: number, col: number) => void;
}

function isPythonFile(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith(".py") || lower.endsWith(".pyi");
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
  diagnostics = [],
  breakpoints = [],
  activeDebugLine = null,
  jumpTarget = null,
  lspClient = null,
  onToggleBreakpoint,
  onNavigateDefinition,
  onChange,
  onSave,
  onRun,
  onCursorChange,
}: CodeEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartmentRef = useRef(new Compartment());

  const callbacksRef = useRef({
    onChange,
    onSave,
    onRun,
    onCursorChange,
    onNavigateDefinition,
    onToggleBreakpoint,
    lspClient,
  });
  callbacksRef.current = {
    onChange,
    onSave,
    onRun,
    onCursorChange,
    onNavigateDefinition,
    onToggleBreakpoint,
    lspClient,
  };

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

    const extensions: Extension[] = [];
    if (isPythonFile(filePath)) {
      extensions.push(
        createDebugGutterExtension((line) => callbacksRef.current.onToggleBreakpoint?.(line)),
      );
    }

    extensions.push(
      basicSetup,
      minimalForgeTheme,
      ruffDiagnosticsExtension,
      langCompartmentRef.current.of(languageForPath(filePath)),
      shortcuts,
      updateListener,
    );

    if (isPythonFile(filePath)) {
      extensions.push(
        createPythonLspExtension({
          filePath,
          getLspClient: () => callbacksRef.current.lspClient ?? null,
          onNavigateDefinition: (target) => callbacksRef.current.onNavigateDefinition?.(target),
        }),
      );
    }

    const state = EditorState.create({
      doc: value,
      extensions,
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    const initialEffects = [];
    if (diagnostics.length > 0) {
      initialEffects.push(setRuffDiagnosticsEffect.of(diagnostics));
    }
    if (isPythonFile(filePath)) {
      initialEffects.push(setBreakpointsEffect.of(breakpoints));
      initialEffects.push(setActiveDebugLineEffect.of(activeDebugLine));
    }
    if (initialEffects.length > 0) {
      view.dispatch({ effects: initialEffects });
    }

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
      effects: setRuffDiagnosticsEffect.of(diagnostics),
    });
  }, [diagnostics, filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !isPythonFile(filePath)) return;
    view.dispatch({
      effects: [
        setBreakpointsEffect.of(breakpoints),
        setActiveDebugLineEffect.of(activeDebugLine),
      ],
    });
  }, [breakpoints, activeDebugLine, filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpTarget) return;
    const lineNum = Math.min(Math.max(1, jumpTarget.line), view.state.doc.lines);
    const lineInfo = view.state.doc.line(lineNum);
    const anchor = Math.min(lineInfo.from + Math.max(0, jumpTarget.col - 1), lineInfo.to);
    view.dispatch({
      selection: { anchor },
      effects: EditorView.scrollIntoView(anchor, { y: "center" }),
    });
    view.focus();
  }, [jumpTarget, filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartmentRef.current.reconfigure(languageForPath(filePath)),
    });
  }, [filePath]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden bg-[#0F1115]" />;
}
