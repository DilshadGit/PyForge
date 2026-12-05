import { describe, expect, it } from "vitest";
import { findMarkdownSpellingIssues, isKnownWord } from "./spellCheck";

describe("spellCheck", () => {
  it("recognizes standard English inflections and Python terms", () => {
    expect(isKnownWord("running")).toBe(true);
    expect(isKnownWord("packages")).toBe(true);
    expect(isKnownWord("fastapi")).toBe(true);
    expect(isKnownWord("pyforge")).toBe(true);
  });

  it("flags common typos with suggestions", () => {
    const issues = findMarkdownSpellingIssues("Update teh PyForge enviroment documnet.");
    expect(issues.map((i) => i.word)).toEqual(["teh", "enviroment", "documnet"]);
    expect(issues[0].suggestion).toBe("the");
    expect(issues[1].suggestion).toBe("environment");
    expect(issues[2].suggestion).toBe("document");
  });

  it("skips fenced code blocks, inline code, and URLs in Markdown", () => {
    const md = [
      "Read https://example.com/teh/enviroment and `teh_var`.",
      "```python",
      "teh_code = 'enviroment'",
      "```",
      "Actual typo: seperate.",
    ].join("\n");
    const issues = findMarkdownSpellingIssues(md);
    expect(issues.map((i) => i.word)).toEqual(["seperate"]);
  });
});
