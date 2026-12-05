import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MarkdownPreview } from "./MarkdownPreview";

describe("MarkdownPreview", () => {
  it("renders headings, code blocks, tables, and task lists", () => {
    const md = [
      "# PyForge Docs",
      "",
      "- [x] Done item",
      "- [ ] Pending item",
      "",
      "| Col A | Col B |",
      "| :--- | :--- |",
      "| 1 | 2 |",
      "",
      "```python",
      "print('hello')",
      "```",
    ].join("\n");

    render(<MarkdownPreview filePath="docs/readme.md" content={md} onClose={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("PyForge Docs");
    expect(screen.getByText("Done item")).toBeInTheDocument();
    expect(screen.getByText("Pending item")).toBeInTheDocument();
    expect(screen.getByText("Col A")).toBeInTheDocument();
    expect(screen.getByText("print('hello')")).toBeInTheDocument();
  });

  it("resolves and opens relative markdown links inside PyForge", () => {
    const onOpenRelative = vi.fn();
    render(
      <MarkdownPreview
        filePath="docs/build-log.md"
        content="See [Install Guide](./install-pyforge.md) for details."
        onOpenRelativeFile={onOpenRelative}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Install Guide" }));
    expect(onOpenRelative).toHaveBeenCalledWith("docs/install-pyforge.md");
  });
});
