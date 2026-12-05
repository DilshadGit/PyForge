import { type Extension, RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";

export const setCoverageMissingLinesEffect = StateEffect.define<number[]>();

function buildCoverageDecorations(doc: EditorView["state"]["doc"], missingLines: number[]): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const unique = [...new Set(missingLines)].sort((a, b) => a - b);
  for (const lineNum of unique) {
    if (lineNum < 1 || lineNum > doc.lines) continue;
    const line = doc.line(lineNum);
    builder.add(
      line.from,
      line.from,
      Decoration.line({
        class: "cm-forge-cov-missing",
        attributes: { title: "Uncovered by pytest coverage" },
      }),
    );
  }
  return builder.finish();
}

const coverageField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let next = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setCoverageMissingLinesEffect)) {
        next = buildCoverageDecorations(tr.state.doc, effect.value);
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export const coverageGutterExtension: Extension = [coverageField];
