import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  startCompletion,
} from "@codemirror/autocomplete";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, hoverTooltip, keymap } from "@codemirror/view";
import type { LspDefinitionTarget, PythonLspClient } from "../lib/lspClient";

interface PythonLspExtensionOptions {
  filePath: string;
  getLspClient: () => PythonLspClient | null;
  onNavigateDefinition: (target: LspDefinitionTarget) => void;
  onFindReferences?: (line: number, col: number) => void;
  onRenameSymbol?: (line: number, col: number, symbolHint: string) => void;
}

function mapLspKindToType(kind?: number): string {
  switch (kind) {
    case 2:
      return "method";
    case 3:
      return "function";
    case 4:
      return "class";
    case 5:
    case 10:
      return "property";
    case 6:
      return "variable";
    case 7:
    case 8:
      return "class";
    case 9:
      return "namespace";
    case 14:
      return "keyword";
    case 21:
      return "constant";
    default:
      return "text";
  }
}

function docToString(doc?: string | { kind?: string; value: string }): string | undefined {
  if (!doc) return undefined;
  if (typeof doc === "string") return doc;
  return doc.value;
}

function renderHoverDom(markdownText: string): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "cm-forge-hover-tooltip";

  const codeBlockRegex = /```(?:python)?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const appendProse = (segment: string) => {
    const lines = segment
      .split("\n")
      .map((line) => line.trimEnd());
    const buffer: string[] = [];

    const flush = () => {
      const text = buffer.join("\n").trim();
      buffer.length = 0;
      if (!text) return;
      const p = document.createElement("div");
      p.className = "cm-forge-hover-prose";
      p.textContent = text;
      dom.appendChild(p);
    };

    for (const line of lines) {
      if (/^-{3,}$/.test(line.trim())) {
        flush();
        const hr = document.createElement("hr");
        hr.className = "cm-forge-hover-hr";
        dom.appendChild(hr);
      } else {
        buffer.push(line);
      }
    }
    flush();
  };

  while ((match = codeBlockRegex.exec(markdownText)) !== null) {
    appendProse(markdownText.slice(lastIndex, match.index));
    const pre = document.createElement("pre");
    pre.className = "cm-forge-hover-code";
    pre.textContent = match[1].trim();
    dom.appendChild(pre);
    lastIndex = match.index + match[0].length;
  }

  appendProse(markdownText.slice(lastIndex));
  return dom;
}

export function createPythonLspExtension({
  filePath,
  getLspClient,
  onNavigateDefinition,
  onFindReferences,
  onRenameSymbol,
}: PythonLspExtensionOptions): Extension {
  const completionSource = async (
    context: CompletionContext,
  ): Promise<CompletionResult | null> => {
    const client = getLspClient();
    if (!client || !client.isReady()) return null;

    const word = context.matchBefore(/[A-Za-z_][A-Za-z0-9_]*/);
    const charBefore = context.state.sliceDoc(Math.max(0, context.pos - 1), context.pos);
    const afterDot = charBefore === ".";

    if (!context.explicit && !afterDot && (!word || word.from === word.to)) {
      return null;
    }

    const text = context.state.doc.toString();
    client.syncDocument(filePath, text);

    const line = context.state.doc.lineAt(context.pos);
    const line0 = line.number - 1;
    const char0 = context.pos - line.from;

    try {
      const items = await client.complete(filePath, line0, char0);
      if (items.length === 0) return null;

      const sorted = [...items].sort((a, b) => {
        const aDunder = a.label.startsWith("__") ? 2 : a.label.startsWith("_") ? 1 : 0;
        const bDunder = b.label.startsWith("__") ? 2 : b.label.startsWith("_") ? 1 : 0;
        if (aDunder !== bDunder) return aDunder - bDunder;
        const aKey = a.sortText ?? a.label;
        const bKey = b.sortText ?? b.label;
        return aKey.localeCompare(bKey);
      });

      const options: Completion[] = sorted.slice(0, 80).map((item) => {
        const boost = item.label.startsWith("__")
          ? -30
          : item.label.startsWith("_")
            ? -10
            : 10;
        return {
          label: item.label,
          type: mapLspKindToType(item.kind),
          detail: item.detail,
          info: docToString(item.documentation),
          apply: item.insertText ?? item.label,
          boost,
        };
      });

      return {
        from: word ? word.from : context.pos,
        options,
        validFor: /^[A-Za-z0-9_]*$/,
      };
    } catch {
      return null;
    }
  };

  const triggerDefinitionAtPos = async (view: EditorView, pos: number): Promise<void> => {
    const client = getLspClient();
    if (!client || !client.isReady()) return;

    client.syncDocument(filePath, view.state.doc.toString());
    const line = view.state.doc.lineAt(pos);
    try {
      const target = await client.definition(filePath, line.number - 1, pos - line.from);
      if (target) {
        onNavigateDefinition(target);
      }
    } catch {
      // Ignore transient LSP errors
    }
  };

  const lspHover = hoverTooltip(
    async (view, pos) => {
      const client = getLspClient();
      if (!client || !client.isReady()) return null;

      const wordRange = view.state.wordAt(pos);
      if (!wordRange) return null;

      client.syncDocument(filePath, view.state.doc.toString());
      const line = view.state.doc.lineAt(pos);
      try {
        const result = await client.hover(filePath, line.number - 1, pos - line.from);
        if (!result) return null;
        return {
          pos: wordRange.from,
          end: wordRange.to,
          above: true,
          create() {
            return { dom: renderHoverDom(result.contents) };
          },
        };
      } catch {
        return null;
      }
    },
    { hoverTime: 320 },
  );

  const dotTriggerListener = EditorView.updateListener.of((update) => {
    if (!update.docChanged) return;
    let typedDot = false;
    update.changes.iterChanges((_fromA, _toA, _fromB, _toB, inserted) => {
      if (inserted.toString() === ".") {
        typedDot = true;
      }
    });
    if (typedDot) {
      window.setTimeout(() => startCompletion(update.view), 10);
    }
  });

  const lspKeymap = keymap.of([
    {
      key: "F12",
      preventDefault: true,
      run: (view) => {
        void triggerDefinitionAtPos(view, view.state.selection.main.head);
        return true;
      },
    },
    {
      key: "Shift-F12",
      preventDefault: true,
      run: (view) => {
        const pos = view.state.selection.main.head;
        const line = view.state.doc.lineAt(pos);
        onFindReferences?.(line.number, pos - line.from + 1);
        return true;
      },
    },
    {
      key: "F2",
      preventDefault: true,
      run: (view) => {
        const pos = view.state.selection.main.head;
        const line = view.state.doc.lineAt(pos);
        const wordRange = view.state.wordAt(pos);
        const symbolHint = wordRange ? view.state.sliceDoc(wordRange.from, wordRange.to) : "";
        onRenameSymbol?.(line.number, pos - line.from + 1, symbolHint);
        return true;
      },
    },
  ]);

  const ctrlClickDefinition = EditorView.domEventHandlers({
    mousedown(event, view) {
      if (!(event.ctrlKey || event.metaKey) || event.button !== 0) return false;
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (pos === null) return false;
      event.preventDefault();
      void triggerDefinitionAtPos(view, pos);
      return true;
    },
  });

  return [
    EditorState.languageData.of(() => [{ autocomplete: completionSource }]),
    lspHover,
    dotTriggerListener,
    lspKeymap,
    ctrlClickDefinition,
  ];
}
