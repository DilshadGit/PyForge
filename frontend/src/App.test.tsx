import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { pyforgeApi } from "./lib/api";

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
});
