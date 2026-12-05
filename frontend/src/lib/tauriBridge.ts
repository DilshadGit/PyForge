import { configureBackend } from "./api";

interface TauriBackendConnection {
  http_base: string;
  ws_base: string;
  token: string;
  port: number;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function bootstrapTauriBackend(): Promise<boolean> {
  if (!isTauriRuntime()) {
    return false;
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const conn = await invoke<TauriBackendConnection>("get_backend_connection");
    configureBackend({
      httpBase: conn.http_base,
      wsBase: conn.ws_base,
      token: conn.token,
    });
    return true;
  } catch {
    return false;
  }
}

export async function pickFolderNative(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Open Python Project Folder",
  });
  return typeof selected === "string" ? selected : null;
}

export type TauriUpdateInstallResult =
  | { status: "unavailable" }
  | { status: "up-to-date" }
  | { status: "installed"; version: string }
  | { status: "error"; message: string };

export async function installTauriUpdate(
  onProgress?: (percent: number | null) => void,
): Promise<TauriUpdateInstallResult> {
  if (!isTauriRuntime()) {
    return { status: "unavailable" };
  }
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const { relaunch } = await import("@tauri-apps/plugin-process");
    const update = await check();
    if (!update) {
      return { status: "up-to-date" };
    }
    let downloaded = 0;
    let total = 0;
    await update.downloadAndInstall((event) => {
      if (event.event === "Started") {
        total = event.data.contentLength ?? 0;
        downloaded = 0;
        onProgress?.(total > 0 ? 0 : null);
      } else if (event.event === "Progress") {
        downloaded += event.data.chunkLength;
        onProgress?.(total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : null);
      } else if (event.event === "Finished") {
        onProgress?.(100);
      }
    });
    await relaunch();
    return { status: "installed", version: update.version };
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Failed to install update",
    };
  }
}
