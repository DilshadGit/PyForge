import { describe, expect, it } from "vitest";
import { extractPythonSymbolTrail } from "./EditorBreadcrumbs";

describe("extractPythonSymbolTrail", () => {
  it("tracks nested class and method under cursor line", () => {
    const code = [
      "class Calculator:",
      "    def add(self, a, b):",
      "        return a + b",
      "",
      "    async def compute(self):",
      "        x = 1",
      "        return x",
    ].join("\n");

    expect(extractPythonSymbolTrail(code, 3)).toEqual(["class Calculator", "def add"]);
    expect(extractPythonSymbolTrail(code, 6)).toEqual(["class Calculator", "def compute"]);
  });

  it("clears symbol trail on top-level statements", () => {
    const code = [
      "def helper():",
      "    return 42",
      "",
      "result = helper()",
    ].join("\n");

    expect(extractPythonSymbolTrail(code, 4)).toEqual([]);
  });
});
