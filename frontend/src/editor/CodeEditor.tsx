import { indentWithTab } from "@codemirror/commands";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { PostgreSQL, sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { indentUnit, StreamLanguage } from "@codemirror/language";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { useEffect, useRef } from "react";
import type { LspDefinitionTarget, PythonLspClient } from "../lib/lspClient";
import type { GitBlameLine, KeymapPreset, LintDiagnostic } from "../lib/types";
import { coverageGutterExtension, setCoverageMissingLinesEffect } from "./coverageGutter";
import {
  createDebugGutterExtension,
  setActiveDebugLineEffect,
  setBreakpointsEffect,
} from "./debugGutter";
import { minimalForgeTheme } from "./forgeTheme";
import { gitBlameExtension, setGitBlameEffect } from "./gitBlame";
import { keymapForPreset } from "./keymaps";
import { createPythonLspExtension } from "./pythonLspExtension";
import { createRuffDiagnosticsExtension, setRuffDiagnosticsEffect } from "./ruffDiagnostics";
import { createSpellCheckExtension } from "./spellCheck";

export interface EditorJumpTarget {
  line: number;
  col: number;
  seq: number;
}

interface CodeEditorProps {
  filePath: string;
  value: string;
  diagnostics?: LintDiagnostic[];
  blameLines?: GitBlameLine[];
  coverageMissingLines?: number[];
  breakpoints?: number[];
  activeDebugLine?: number | null;
  jumpTarget?: EditorJumpTarget | null;
  keymapPreset?: KeymapPreset;
  spellCheckEnabled?: boolean;
  lspClient?: PythonLspClient | null;
  onToggleBreakpoint?: (line: number) => void;
  onNavigateDefinition?: (target: LspDefinitionTarget) => void;
  onFindReferences?: (line: number, col: number) => void;
  onRenameSymbol?: (line: number, col: number, symbolHint: string) => void;
  onRunSelectionOrCell?: (code: string, label: string) => void;
  onQuickFix?: () => void;
  onChange: (nextValue: string) => void;
  onSave: () => void;
  onRun?: () => void;
  onCursorChange?: (line: number, col: number) => void;
}

function extractSelectionOrCell(view: EditorView, filePath: string): { code: string; label: string } | null {
  const { from, to, head } = view.state.selection.main;
  if (from !== to) {
    const selected = view.state.sliceDoc(from, to).trim();
    if (selected) {
      return { code: selected, label: `${filePath} (selection)` };
    }
  }

  const doc = view.state.doc;
  const cursorLine = doc.lineAt(head).number;
  const lines: string[] = [];
  for (let i = 1; i <= doc.lines; i += 1) {
    lines.push(doc.line(i).text);
  }

  const isCellMarker = (line: string) => /^\s*#\s*%%/.test(line);
  const hasCells = lines.some(isCellMarker);
  if (hasCells) {
    let start = 0;
    for (let i = cursorLine - 1; i >= 0; i -= 1) {
      if (isCellMarker(lines[i])) {
        start = i + 1;
        break;
      }
    }
    let end = lines.length;
    for (let i = cursorLine; i < lines.length; i += 1) {
      if (isCellMarker(lines[i])) {
        end = i;
        break;
      }
    }
    const cellCode = lines.slice(start, end).join("\n").trim();
    if (cellCode) {
      return { code: cellCode, label: `${filePath} (# %% cell L${start + 1})` };
    }
  }

  const single = doc.line(cursorLine).text.trim();
  return single ? { code: single, label: `${filePath}:${cursorLine}` } : null;
}

function isPythonFile(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith(".py") || lower.endsWith(".pyi");
}

export function languageForPath(path: string): Extension {
  const lower = path.toLowerCase();
  const base = lower.split(/[/\\]/).pop() ?? lower;
  if (lower.endsWith(".py") || lower.endsWith(".pyi")) {
    return python();
  }
  if (lower.endsWith(".sql")) {
    return sql({ dialect: PostgreSQL });
  }
  if (
    base === "dockerfile" ||
    base.startsWith("dockerfile.") ||
    base.endsWith(".dockerfile") ||
    base === "containerfile" ||
    base.startsWith("containerfile.")
  ) {
    return StreamLanguage.define(dockerFile);
  }
  if (
    lower.endsWith(".sh") ||
    lower.endsWith(".bash") ||
    lower.endsWith(".zsh") ||
    base === ".env" ||
    base.startsWith(".env.")
  ) {
    return StreamLanguage.define(shell);
  }
  if (lower.endsWith(".ini") || lower.endsWith(".cfg") || lower.endsWith(".conf")) {
    return StreamLanguage.define(properties);
  }
  if (lower.endsWith(".json")) {
    return json();
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return markdown();
  }
  if (lower.endsWith(".toml")) {
    return StreamLanguage.define(toml);
  }
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) {
    return yaml();
  }
  if (lower.endsWith(".tsx")) {
    return javascript({ typescript: true, jsx: true });
  }
  if (lower.endsWith(".ts") || lower.endsWith(".mts") || lower.endsWith(".cts")) {
    return javascript({ typescript: true });
  }
  if (lower.endsWith(".jsx")) {
    return javascript({ jsx: true });
  }
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {
    return javascript();
  }
  if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    return html();
  }
  if (lower.endsWith(".css")) {
    return css();
  }
  return [];
}

export function CodeEditor({
  filePath,
  value,
  diagnostics = [],
  blameLines = [],
  coverageMissingLines = [],
  breakpoints = [],
  activeDebugLine = null,
  jumpTarget = null,
  keymapPreset = "default",
  spellCheckEnabled = true,
  lspClient = null,
  onToggleBreakpoint,
  onNavigateDefinition,
  onFindReferences,
  onRenameSymbol,
  onRunSelectionOrCell,
  onQuickFix,
  onChange,
  onSave,
  onRun,
  onCursorChange,
}: CodeEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartmentRef = useRef(new Compartment());
  const keymapCompartmentRef = useRef(new Compartment());
  const spellCompartmentRef = useRef(new Compartment());
  const lastSyncedValueRef = useRef<string>(value);

  const callbacksRef = useRef({
    onChange,
    onSave,
    onRun,
    onCursorChange,
    onNavigateDefinition,
    onFindReferences,
    onRenameSymbol,
    onToggleBreakpoint,
    onRunSelectionOrCell,
    onQuickFix,
    lspClient,
  });
  callbacksRef.current = {
    onChange,
    onSave,
    onRun,
    onCursorChange,
    onNavigateDefinition,
    onFindReferences,
    onRenameSymbol,
    onToggleBreakpoint,
    onRunSelectionOrCell,
    onQuickFix,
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
      {
        key: "Shift-Enter",
        preventDefault: true,
        run: (view) => {
          if (!isPythonFile(filePath)) return false;
          const extracted = extractSelectionOrCell(view, filePath);
          if (extracted) {
            callbacksRef.current.onRunSelectionOrCell?.(extracted.code, extracted.label);
            return true;
          }
          return false;
        },
      },
    ]);

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        const nextText = update.state.doc.toString();
        lastSyncedValueRef.current = nextText;
        callbacksRef.current.onChange(nextText);
      }
      if (update.selectionSet || update.docChanged) {
        const pos = update.state.selection.main.head;
        const line = update.state.doc.lineAt(pos);
        callbacksRef.current.onCursorChange?.(line.number, pos - line.from + 1);
      }
    });

    const extensions: Extension[] = [];
    if (isPythonFile(filePath) || lspClient) {
      extensions.push(
        createDebugGutterExtension((line) => callbacksRef.current.onToggleBreakpoint?.(line)),
      );
    }

    extensions.push(
      basicSetup,
      indentUnit.of("    "),
      EditorState.tabSize.of(4),
      minimalForgeTheme,
      createRuffDiagnosticsExtension(() => callbacksRef.current.onQuickFix?.()),
      coverageGutterExtension,
      gitBlameExtension,
      keymapCompartmentRef.current.of(keymapForPreset(keymapPreset)),
      keymap.of([indentWithTab]),
      langCompartmentRef.current.of(languageForPath(filePath)),
      spellCompartmentRef.current.of(
        spellCheckEnabled ? createSpellCheckExtension(filePath) : [],
      ),
      shortcuts,
      updateListener,
    );

    if (isPythonFile(filePath) || lspClient) {
      extensions.push(
        createPythonLspExtension({
          filePath,
          getLspClient: () => callbacksRef.current.lspClient ?? null,
          onNavigateDefinition: (target) => callbacksRef.current.onNavigateDefinition?.(target),
          onFindReferences: (line, col) => callbacksRef.current.onFindReferences?.(line, col),
          onRenameSymbol: (line, col, symbolHint) =>
            callbacksRef.current.onRenameSymbol?.(line, col, symbolHint),
        }),
      );
    }

    const state = EditorState.create({
      doc: value,
      extensions,
    });
    lastSyncedValueRef.current = value;

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    const initialEffects = [];
    if (diagnostics.length > 0) {
      initialEffects.push(setRuffDiagnosticsEffect.of(diagnostics));
    }
    if (blameLines.length > 0) {
      initialEffects.push(setGitBlameEffect.of(blameLines));
    }
    if (isPythonFile(filePath) || lspClient) {
      initialEffects.push(setBreakpointsEffect.of(breakpoints));
      initialEffects.push(setActiveDebugLineEffect.of(activeDebugLine));
    }
    if (coverageMissingLines.length > 0) {
      initialEffects.push(setCoverageMissingLinesEffect.of(coverageMissingLines));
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
    if (!view || value === lastSyncedValueRef.current) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      const prevSel = view.state.selection.main;
      const nextLen = value.length;
      const anchor = Math.min(prevSel.anchor, nextLen);
      const head = Math.min(prevSel.head, nextLen);
      lastSyncedValueRef.current = value;
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        selection: { anchor, head },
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
    if (!view) return;
    view.dispatch({
      effects: setGitBlameEffect.of(blameLines),
    });
  }, [blameLines, filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: spellCompartmentRef.current.reconfigure(
        spellCheckEnabled ? createSpellCheckExtension(filePath) : [],
      ),
    });
  }, [spellCheckEnabled, filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setCoverageMissingLinesEffect.of(coverageMissingLines),
    });
  }, [coverageMissingLines, filePath]);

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
      effects: keymapCompartmentRef.current.reconfigure(keymapForPreset(keymapPreset)),
    });
  }, [keymapPreset, filePath]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden bg-[#0F1115]" />;
}
