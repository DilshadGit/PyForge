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
    vi.spyOn(pyforgeApi, "gitStatus").mockResolvedValue({
      is_repo: true,
      branch: "milestone_6_git_workbench",
      ahead: 0,
      behind: 0,
      changes: [
        {
          path: "app.py",
          index_status: ".",
          worktree_status: "M",
          staged: false,
          unstaged: true,
          untracked: false,
        },
      ],
    });
    vi.spyOn(pyforgeApi, "gitBranches").mockResolvedValue([
      { name: "main", is_current: false },
      { name: "milestone_6_git_workbench", is_current: true },
    ]);
    vi.spyOn(pyforgeApi, "gitLog").mockResolvedValue([
      {
        sha: "abcdef1234567890",
        short_sha: "abcdef1",
        subject: "feat: initial commit",
        author: "PyForge",
        relative_date: "1 hour ago",
      },
    ]);
    vi.spyOn(pyforgeApi, "listPlugins").mockResolvedValue([
      {
        id: "todo-scanner",
        name: "TODO & FIXME Scanner",
        version: "0.1.0",
        api_version: "1.0",
        description: "Scans workspace for TODO markers",
        author: "PyForge Official",
        source: "builtin",
        enabled: true,
        loaded: true,
        error: null,
        commands: [{ id: "scan", title: "Scan Workspace for TODOs", description: "" }],
      },
    ]);
    vi.spyOn(pyforgeApi, "getSettings").mockResolvedValue({
      format_on_save: true,
      auto_save: false,
      auto_save_delay_ms: 1200,
      font_size: 13,
      theme: "minimal-forge-dark",
      keymap_preset: "default",
      crash_reporting_enabled: false,
      auto_check_updates: true,
    });
    vi.spyOn(pyforgeApi, "checkForUpdates").mockResolvedValue({
      current_version: "0.1.0",
      latest_version: "0.1.0",
      update_available: false,
      release_url: null,
      release_notes: null,
      checked_at: "2026-12-05T00:00:00Z",
      error: null,
    });
    vi.spyOn(pyforgeApi, "getCrashReports").mockResolvedValue({
      enabled: false,
      log_path: "/tmp/crashes.jsonl",
      reports: [],
    });
    vi.spyOn(pyforgeApi, "listRunConfigs").mockResolvedValue({ configs: [] });
    vi.spyOn(pyforgeApi, "gitBlame").mockResolvedValue({ path: "app.py", lines: [] });
    vi.spyOn(pyforgeApi, "listPluginWidgets").mockResolvedValue([]);
    vi.spyOn(pyforgeApi, "listPluginThemes").mockResolvedValue([]);
    vi.spyOn(pyforgeApi, "dispatchPluginEvent").mockResolvedValue({ triggered: 0, messages: [] });
    vi.spyOn(pyforgeApi, "saveSettings").mockImplementation(async (s) => s);
    vi.spyOn(pyforgeApi, "getWorkspaceSession").mockResolvedValue({
      open_tabs: [],
      active_tab: null,
      breakpoints: {},
      sidebar_view: "explorer",
      drawer_open: false,
      drawer_tab: "run",
    });
    vi.spyOn(pyforgeApi, "saveWorkspaceSession").mockImplementation(async (s) => s);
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

  it("opens Git Workbench sidebar and shows active branch in status bar", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("milestone_6_git_workbench")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText("Source Control"));

    await waitFor(() => {
      expect(screen.getByText("Source Control")).toBeInTheDocument();
      expect(screen.getByLabelText("Git commit message")).toBeInTheDocument();
      expect(screen.getByText("Changes (1)")).toBeInTheDocument();
      expect(screen.getByText("feat: initial commit")).toBeInTheDocument();
    });
  });

  it("opens Python Plugins sidebar and renders discovered plugins", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByLabelText("Python Plugins")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText("Python Plugins"));

    await waitFor(() => {
      expect(screen.getByText("TODO & FIXME Scanner")).toBeInTheDocument();
      expect(screen.getByText("Scan Workspace for TODOs")).toBeInTheDocument();
    });
  });

  it("opens PyForge Settings modal with Ctrl+, and toggles Auto-Save", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByLabelText("PyForge Settings")).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: ",", ctrlKey: true });

    await waitFor(() => {
      expect(screen.getByText("PyForge Settings")).toBeInTheDocument();
      expect(screen.getByLabelText("Toggle Auto-Save")).toBeInTheDocument();
    });
  });
});
