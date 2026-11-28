export interface HealthResponse {
  status: "ok";
  version: string;
  workspace: string | null;
}

export interface WorkspaceInfo {
  path: string;
  name: string;
  active_env: string | null;
}

export interface RecentWorkspace {
  path: string;
  name: string;
  last_opened: string;
}

export interface FileNode {
  name: string;
  path: string;
  kind: "file" | "directory";
  size: number | null;
  has_children: boolean;
}

export interface FileTreeResponse {
  root: string;
  relative_path: string;
  entries: FileNode[];
}

export interface FileContentResponse {
  path: string;
  content: string;
  mtime: number;
  size: number;
}

export interface FileWriteResponse {
  path: string;
  mtime: number;
  size: number;
}

export type FileOpKind = "create_file" | "create_dir" | "rename" | "delete";

export interface FileOpResponse {
  ok: boolean;
  op: FileOpKind;
  path: string;
  new_path: string | null;
}

export interface PythonEnvInfo {
  id: string;
  name: string;
  executable: string;
  version: string;
  kind: "uv" | "venv" | "poetry" | "conda" | "system";
  is_active: boolean;
}

export type RunMode = "file" | "module" | "pytest";

export interface RunSessionInfo {
  run_id: string;
  mode: string;
  target: string;
  command: string[];
  status: "running" | "finished" | "stopped" | "error";
  exit_code: number | null;
}

export type RunStreamEvent =
  | { type: "output"; stream: "stdout" | "stderr"; data: string }
  | { type: "exit"; status: string; exit_code: number | null }
  | { type: "error"; message: string };

export interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params: Record<string, unknown>;
}

export interface LintDiagnostic {
  code: string;
  message: string;
  severity: "error" | "warning";
  line: number;
  col: number;
  end_line: number;
  end_col: number;
  fixable: boolean;
}

export interface RuffCheckResponse {
  path: string;
  diagnostics: LintDiagnostic[];
  available: boolean;
}

export interface RuffFormatResponse {
  path: string;
  content: string;
  changed: boolean;
  available: boolean;
}

export interface SearchMatch {
  path: string;
  line: number;
  col: number;
  text: string;
}

export interface SearchResponse {
  query: string;
  matches: SearchMatch[];
  truncated: boolean;
  engine: "ripgrep" | "python";
}

export interface FileIndexResponse {
  files: string[];
  truncated: boolean;
}

export interface TerminalSessionInfo {
  term_id: string;
  shell: string;
  cwd: string;
  active_env: string | null;
  virtual_env: string | null;
  status: "running" | "exited" | "closed";
  exit_code: number | null;
}

export type TerminalStreamEvent =
  | { type: "output"; data: string }
  | { type: "exit"; status: string; exit_code: number | null };
