import { describe, expect, it } from "vitest";
import { applyLspTextEdits } from "./lspClient";

describe("applyLspTextEdits", () => {
  it("applies multiple edits across lines and columns without offset drift", () => {
    const source = [
      "def greet(name: str) -> str:",
      "    return f'hello {name}'",
      "",
      "msg = greet('world')",
    ].join("\n");

    const updated = applyLspTextEdits(source, [
      { startLine: 0, startCol: 4, endLine: 0, endCol: 9, newText: "welcome" },
      { startLine: 3, startCol: 6, endLine: 3, endCol: 11, newText: "welcome" },
    ]);

    expect(updated).toBe(
      [
        "def welcome(name: str) -> str:",
        "    return f'hello {name}'",
        "",
        "msg = welcome('world')",
      ].join("\n"),
    );
  });

  it("handles multiple edits on the same line in arbitrary order", () => {
    const source = "total = count + count * 2";
    const updated = applyLspTextEdits(source, [
      { startLine: 0, startCol: 8, endLine: 0, endCol: 13, newText: "items" },
      { startLine: 0, startCol: 16, endLine: 0, endCol: 21, newText: "items" },
    ]);
    expect(updated).toBe("total = items + items * 2");
  });

  it("returns original content when edits array is empty", () => {
    expect(applyLspTextEdits("x = 1\n", [])).toBe("x = 1\n");
  });
});
