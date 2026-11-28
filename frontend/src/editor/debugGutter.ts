import {
  type Extension,
  RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  gutter,
  keymap,
} from "@codemirror/view";

export const setBreakpointsEffect = StateEffect.define<number[]>();
export const setActiveDebugLineEffect = StateEffect.define<number | null>();

class BreakpointMarker extends GutterMarker {
  toDOM() {
    const el = document.createElement("span");
    el.className = "cm-forge-bp-dot";
    el.title = "Breakpoint (click to remove)";
    return el;
  }
}

class ActiveExecutionMarker extends GutterMarker {
  toDOM() {
    const el = document.createElement("span");
    el.className = "cm-forge-exec-arrow";
    el.textContent = "▶";
    el.title = "Paused execution line";
    return el;
  }
}

class CombinedMarker extends GutterMarker {
  toDOM() {
    const wrap = document.createElement("span");
    wrap.className = "cm-forge-bp-combined";
    const arrow = document.createElement("span");
    arrow.className = "cm-forge-exec-arrow";
    arrow.textContent = "▶";
    wrap.appendChild(arrow);
    return wrap;
  }
}

const bpMarker = new BreakpointMarker();
const execMarker = new ActiveExecutionMarker();
const combinedMarker = new CombinedMarker();

const debugStateField = StateField.define<{
  breakpoints: number[];
  activeLine: number | null;
  markers: RangeSet<GutterMarker>;
  lineDecorations: DecorationSet;
}>({
  create() {
    return {
      breakpoints: [],
      activeLine: null,
      markers: RangeSet.empty,
      lineDecorations: Decoration.none,
    };
  },
  update(value, tr) {
    let breakpoints = value.breakpoints;
    let activeLine = value.activeLine;
    let dirty = tr.docChanged;

    for (const effect of tr.effects) {
      if (effect.is(setBreakpointsEffect)) {
        breakpoints = effect.value;
        dirty = true;
      } else if (effect.is(setActiveDebugLineEffect)) {
        activeLine = effect.value;
        dirty = true;
      }
    }

    if (!dirty) return value;

    const lineCount = tr.state.doc.lines;
    const bpSet = new Set(breakpoints.filter((l) => l >= 1 && l <= lineCount));
    const validActive =
      activeLine !== null && activeLine >= 1 && activeLine <= lineCount ? activeLine : null;

    const markerLines = new Set<number>(bpSet);
    if (validActive !== null) markerLines.add(validActive);
    const sortedLines = Array.from(markerLines).sort((a, b) => a - b);

    const gutterBuilder = new RangeSetBuilder<GutterMarker>();
    for (const lineNum of sortedLines) {
      const lineInfo = tr.state.doc.line(lineNum);
      if (validActive === lineNum && bpSet.has(lineNum)) {
        gutterBuilder.add(lineInfo.from, lineInfo.from, combinedMarker);
      } else if (validActive === lineNum) {
        gutterBuilder.add(lineInfo.from, lineInfo.from, execMarker);
      } else {
        gutterBuilder.add(lineInfo.from, lineInfo.from, bpMarker);
      }
    }

    const decoBuilder = new RangeSetBuilder<Decoration>();
    if (validActive !== null) {
      const lineInfo = tr.state.doc.line(validActive);
      decoBuilder.add(
        lineInfo.from,
        lineInfo.from,
        Decoration.line({ class: "cm-forge-debug-active-line" }),
      );
    }

    return {
      breakpoints,
      activeLine,
      markers: gutterBuilder.finish(),
      lineDecorations: decoBuilder.finish(),
    };
  },
  provide: (field) => EditorView.decorations.from(field, (v) => v.lineDecorations),
});

export function createDebugGutterExtension(
  onToggleBreakpoint: (line: number) => void,
): Extension {
  const bpGutter = gutter({
    class: "cm-forge-bp-gutter",
    markers: (view) => view.state.field(debugStateField).markers,
    initialSpacer: () => bpMarker,
    domEventHandlers: {
      mousedown(view, line) {
        const lineNum = view.state.doc.lineAt(line.from).number;
        onToggleBreakpoint(lineNum);
        return true;
      },
    },
  });

  const f9Keymap = keymap.of([
    {
      key: "F9",
      preventDefault: true,
      run: (view) => {
        const lineNum = view.state.doc.lineAt(view.state.selection.main.head).number;
        onToggleBreakpoint(lineNum);
        return true;
      },
    },
  ]);

  return [debugStateField, bpGutter, f9Keymap];
}
