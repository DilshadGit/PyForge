import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { pyforgeApi } from "./lib/api";

vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    cols = 100;
    rows = 24;
    loadAddon() {}
    open() {}
    write() {}
    writeln() {}
    clear() {}
    reset() {}
    focus() {}
    dispose() {}
    onData() {
      return { dispose() {} };
    }
  },
}));

vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit() {}
  },
}));

describe("PyForge Minimal Forge UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(pyforgeApi, "health").mockResolvedValue({
      status: "ok",
      version: "0.1.0",
      workspace: "/tmp/demo",
    });
    vi.spyOn(pyforgeApi, "currentWorkspace").mockResolvedValue({
      path: "/tmp/demo",
      name: "demo",
      active_env: "/tmp/demo/.venv/bin/python",
    });
    vi.spyOn(pyforgeApi, "recentWorkspaces").mockResolvedValue([]);
    vi.spyOn(pyforgeApi, "listEnvs").mockResolvedValue([
      {
        id: "abc123",
        name: ".venv (uv)",
        executable: "/tmp/demo/.venv/bin/python",
        version: "3.14.3",
        kind: "uv",
        is_active: true,
      },
    ]);
    vi.spyOn(pyforgeApi, "getFileTree").mockResolvedValue({
      root: "/tmp/demo",
      relative_path: "",
      entries: [
        {
          name: "app.py",
          path: "app.py",
          kind: "file",
          size: 42,
          has_children: false,
        },
      ],
    });
    vi.spyOn(pyforgeApi, "listWorkspaceFiles").mockResolvedValue({
      files: ["app.py", "utils/math_ops.py"],
      truncated: false,
    });
    vi.spyOn(pyforgeApi, "readFile").mockResolvedValue({
      path: "app.py",
      content: "import os\n\nprint('hi')\n",
      mtime: 1000,
      size: 24,
    });
    vi.spyOn(pyforgeApi, "ruffCheck").mockResolvedValue({
      path: "app.py",
      available: true,
      diagnostics: [
        {
          code: "F401",
          message: "`os` imported but unused",
          severity: "warning",
          line: 1,
          col: 8,
          end_line: 1,
          end_col: 10,
          fixable: true,
        },
      ],
    });
  });

  it("renders PyForge header, file explorer, and Smart Python Environment Ribbon", async () => {
    render(<App />);

    expect(screen.getAllByText("PyForge").length).toBeGreaterThan(0);

    await waitFor(() => {
      expect(screen.getByText("app.py")).toBeInTheDocument();
      expect(screen.getByText("Python 3.14.3")).toBeInTheDocument();
      expect(screen.getByText("Engine v0.1.0")).toBeInTheDocument();
    });
  });

  it("opens Command Forge with Ctrl+P and lists workspace files", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("app.py")).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: "p", ctrlKey: true });

    await waitFor(() => {
      expect(screen.getByLabelText("Command Forge quick open and commands")).toBeInTheDocument();
      expect(screen.getByText("utils/math_ops.py")).toBeInTheDocument();
    });
  });

  it("opens Visual Python Debugger sidebar from the Activity Rail", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByLabelText("Visual Python Debugger")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText("Visual Python Debugger"));

    await waitFor(() => {
      expect(screen.getByText("Variables")).toBeInTheDocument();
      expect(screen.getByText("Call Stack")).toBeInTheDocument();
      expect(screen.getByText("Breakpoints")).toBeInTheDocument();
      expect(screen.getByLabelText("Evaluate Python expression")).toBeInTheDocument();
    });
  });
});
