import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { coverageGutterExtension, setCoverageMissingLinesEffect } from "./coverageGutter";

describe("coverageGutterExtension", () => {
  it("applies and clears missing-line coverage decorations safely", () => {
    const state = EditorState.create({
      doc: "line 1\nline 2\nline 3\n",
      extensions: [coverageGutterExtension],
    });

    const withCoverage = state.update({
      effects: setCoverageMissingLinesEffect.of([2, 99, -1]),
    }).state;
    expect(withCoverage.doc.lines).toBe(4);

    const cleared = withCoverage.update({
      effects: setCoverageMissingLinesEffect.of([]),
    }).state;
    expect(cleared.doc.lines).toBe(4);
  });
});
