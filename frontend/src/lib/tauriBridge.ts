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
