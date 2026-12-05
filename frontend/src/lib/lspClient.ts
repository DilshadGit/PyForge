import { buildWsUrl } from "./api";

export type LspConnectionStatus = "disconnected" | "connecting" | "ready" | "unavailable";

export interface LspCompletionItem {
  label: string;
  kind?: number;
  detail?: string;
  documentation?: string | { kind?: string; value: string };
  insertText?: string;
  sortText?: string;
}

export interface LspHoverResult {
  contents: string;
}

export interface LspDefinitionTarget {
  path: string | null;
  externalUri: string;
  line: number;
  col: number;
}

export interface LspReferenceLocation {
  path: string | null;
  externalUri: string;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
}

export interface LspTextEdit {
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
  newText: string;
}

export interface LspFileEditGroup {
  path: string | null;
  uri: string;
  edits: LspTextEdit[];
}

export interface LspPrepareRenameResult {
  placeholder?: string;
  line: number;
  col: number;
}

interface RawLspRange {
  start: { line: number; character: number };
  end: { line: number; character: number };
}

interface RawLspTextEdit {
  range: RawLspRange;
  newText: string;
}

export function applyLspTextEdits(content: string, edits: LspTextEdit[]): string {
  if (edits.length === 0) return content;

  const lineStarts: number[] = [0];
  for (let i = 0; i < content.length; i += 1) {
    if (content[i] === "\n") {
      lineStarts.push(i + 1);
    }
  }

  const toOffset = (line0: number, col0: number): number => {
    if (line0 < 0) return 0;
    if (line0 >= lineStarts.length) return content.length;
    const lineStart = lineStarts[line0];
    const nextLineStart =
      line0 + 1 < lineStarts.length ? lineStarts[line0 + 1] - 1 : content.length;
    return Math.min(lineStart + Math.max(0, col0), nextLineStart);
  };

  const indexed = edits
    .map((edit) => ({
      from: toOffset(edit.startLine, edit.startCol),
      to: toOffset(edit.endLine, edit.endCol),
      newText: edit.newText,
    }))
    .sort((a, b) => (b.from !== a.from ? b.from - a.from : b.to - a.to));

  let next = content;
  for (const edit of indexed) {
    next = next.slice(0, edit.from) + edit.newText + next.slice(edit.to);
  }
  return next;
}

interface PendingRequest {
  resolve: (result: unknown) => void;
  reject: (reason: Error) => void;
  timer: number;
}

function encodePathSegments(relPath: string): string {
  return relPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function extractHoverText(contents: unknown): string {
  if (!contents) return "";
  if (typeof contents === "string") return contents;
  if (Array.isArray(contents)) {
    return contents.map(extractHoverText).filter(Boolean).join("\n\n");
  }
  if (typeof contents === "object" && "value" in contents) {
    const val = (contents as { value?: unknown }).value;
    return typeof val === "string" ? val : "";
  }
  return "";
}

export class PythonLspClient {
  private ws: WebSocket | null = null;
  private status: LspConnectionStatus = "disconnected";
  private rootUri: string | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private docVersions = new Map<string, number>();
  private docContents = new Map<string, string>();
  private onStatusChange?: (status: LspConnectionStatus) => void;
  private language: string;

  constructor(onStatusChange?: (status: LspConnectionStatus) => void, language = "python") {
    this.onStatusChange = onStatusChange;
    this.language = language;
  }

  private setStatus(next: LspConnectionStatus): void {
    this.status = next;
    this.onStatusChange?.(next);
  }

  getStatus(): LspConnectionStatus {
    return this.status;
  }

  isReady(): boolean {
    return this.status === "ready" && this.ws?.readyState === WebSocket.OPEN && this.rootUri !== null;
  }

  connect(): void {
    this.disconnect();
    this.setStatus("connecting");

    const ws = new WebSocket(buildWsUrl(`/ws/lsp/${encodeURIComponent(this.language)}`));
    this.ws = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as Record<string, unknown>;
        if (msg.method === "pyforge/lspReady") {
          const params = (msg.params ?? {}) as { rootUri?: string };
          this.rootUri = params.rootUri ?? null;
          this.setStatus("ready");
          this.reopenTrackedDocuments();
          return;
        }
        if (msg.method === "pyforge/lspError") {
          this.setStatus("unavailable");
          return;
        }
        if (typeof msg.id === "number") {
          const pending = this.pending.get(msg.id);
          if (pending) {
            window.clearTimeout(pending.timer);
            this.pending.delete(msg.id);
            if (msg.error) {
              const errMsg =
                typeof (msg.error as { message?: string }).message === "string"
                  ? (msg.error as { message: string }).message
                  : "LSP request failed";
              pending.reject(new Error(errMsg));
            } else {
              pending.resolve(msg.result);
            }
          }
        }
      } catch {
        // Ignore malformed JSON-RPC frames
      }
    };

    ws.onerror = () => {
      if (this.status !== "unavailable") {
        this.setStatus("disconnected");
      }
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
      }
      this.rejectAllPending("LSP connection closed");
      if (this.status !== "unavailable") {
        this.setStatus("disconnected");
      }
    };
  }

  disconnect(): void {
    this.rejectAllPending("LSP disconnected");
    if (this.ws) {
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.close();
      this.ws = null;
    }
    this.rootUri = null;
    this.docVersions.clear();
    this.docContents.clear();
    this.setStatus("disconnected");
  }

  private rejectAllPending(reason: string): void {
    for (const req of this.pending.values()) {
      window.clearTimeout(req.timer);
      req.reject(new Error(reason));
    }
    this.pending.clear();
  }

  private toUri(relPath: string): string | null {
    if (!this.rootUri) return null;
    const base = this.rootUri.replace(/\/$/, "");
    const cleaned = relPath.replace(/^\/+/, "");
    return `${base}/${encodePathSegments(cleaned)}`;
  }

  private fromUri(uri: string): string | null {
    if (!this.rootUri) return null;
    const base = `${this.rootUri.replace(/\/$/, "")}/`;
    if (!uri.startsWith(base)) return null;
    const tail = uri.slice(base.length);
    return tail
      .split("/")
      .map((seg) => decodeURIComponent(seg))
      .join("/");
  }

  private sendNotification(method: string, params: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ jsonrpc: "2.0", method, params }));
  }

  private sendRequest<T>(method: string, params: Record<string, unknown>, timeoutMs = 8000): Promise<T> {
    if (!this.isReady() || !this.ws) {
      return Promise.reject(new Error("Python LSP is not ready"));
    }
    const id = this.nextId;
    this.nextId += 1;

    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`LSP request '${method}' timed out`));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (val: unknown) => void,
        reject,
        timer,
      });

      try {
        this.ws?.send(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
      } catch (err) {
        window.clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error("Failed to send LSP request"));
      }
    });
  }

  private reopenTrackedDocuments(): void {
    for (const [relPath, text] of this.docContents.entries()) {
      const uri = this.toUri(relPath);
      if (!uri) continue;
      const version = 1;
      this.docVersions.set(relPath, version);
      this.sendNotification("textDocument/didOpen", {
        textDocument: {
          uri,
          languageId: this.language,
          version,
          text,
        },
      });
    }
  }

  syncDocument(relPath: string, text: string): void {
    const previousText = this.docContents.get(relPath);
    this.docContents.set(relPath, text);
    if (!this.isReady()) return;

    const uri = this.toUri(relPath);
    if (!uri) return;

    const currentVersion = this.docVersions.get(relPath);
    if (currentVersion === undefined) {
      this.docVersions.set(relPath, 1);
      this.sendNotification("textDocument/didOpen", {
        textDocument: {
          uri,
          languageId: "python",
          version: 1,
          text,
        },
      });
      return;
    }

    if (previousText === text) return;
    const nextVersion = currentVersion + 1;
    this.docVersions.set(relPath, nextVersion);
    this.sendNotification("textDocument/didChange", {
      textDocument: { uri, version: nextVersion },
      contentChanges: [{ text }],
    });
  }

  closeDocument(relPath: string): void {
    const uri = this.toUri(relPath);
    const wasOpen = this.docVersions.has(relPath);
    this.docVersions.delete(relPath);
    this.docContents.delete(relPath);
    if (wasOpen && uri && this.isReady()) {
      this.sendNotification("textDocument/didClose", {
        textDocument: { uri },
      });
    }
  }

  async complete(relPath: string, line0: number, char0: number): Promise<LspCompletionItem[]> {
    const uri = this.toUri(relPath);
    if (!uri || !this.isReady()) return [];
    const result = await this.sendRequest<LspCompletionItem[] | { items?: LspCompletionItem[] } | null>(
      "textDocument/completion",
      {
        textDocument: { uri },
        position: { line: line0, character: char0 },
      },
    );
    if (!result) return [];
    if (Array.isArray(result)) return result;
    return Array.isArray(result.items) ? result.items : [];
  }

  async hover(relPath: string, line0: number, char0: number): Promise<LspHoverResult | null> {
    const uri = this.toUri(relPath);
    if (!uri || !this.isReady()) return null;
    const result = await this.sendRequest<{ contents?: unknown } | null>("textDocument/hover", {
      textDocument: { uri },
      position: { line: line0, character: char0 },
    });
    if (!result || !result.contents) return null;
    const text = extractHoverText(result.contents).trim();
    return text ? { contents: text } : null;
  }

  async definition(
    relPath: string,
    line0: number,
    char0: number,
  ): Promise<LspDefinitionTarget | null> {
    const uri = this.toUri(relPath);
    if (!uri || !this.isReady()) return null;
    const result = await this.sendRequest<
      | { uri: string; range: { start: { line: number; character: number } } }
      | Array<{ uri: string; range: { start: { line: number; character: number } } }>
      | null
    >("textDocument/definition", {
      textDocument: { uri },
      position: { line: line0, character: char0 },
    });
    if (!result) return null;
    const first = Array.isArray(result) ? result[0] : result;
    if (!first?.uri || !first.range?.start) return null;
    return {
      path: this.fromUri(first.uri),
      externalUri: first.uri,
      line: first.range.start.line + 1,
      col: first.range.start.character + 1,
    };
  }

  async references(
    relPath: string,
    line0: number,
    char0: number,
    includeDeclaration = true,
  ): Promise<LspReferenceLocation[]> {
    const uri = this.toUri(relPath);
    if (!uri || !this.isReady()) return [];
    const result = await this.sendRequest<Array<{ uri: string; range: RawLspRange }> | null>(
      "textDocument/references",
      {
        textDocument: { uri },
        position: { line: line0, character: char0 },
        context: { includeDeclaration },
      },
    );
    if (!Array.isArray(result)) return [];
    return result
      .filter((loc) => Boolean(loc?.uri && loc?.range?.start && loc?.range?.end))
      .map((loc) => ({
        path: this.fromUri(loc.uri),
        externalUri: loc.uri,
        line: loc.range.start.line + 1,
        col: loc.range.start.character + 1,
        endLine: loc.range.end.line + 1,
        endCol: loc.range.end.character + 1,
      }));
  }

  async prepareRename(
    relPath: string,
    line0: number,
    char0: number,
  ): Promise<LspPrepareRenameResult | null> {
    const uri = this.toUri(relPath);
    if (!uri || !this.isReady()) return null;
    const result = await this.sendRequest<
      | { range: RawLspRange; placeholder?: string }
      | RawLspRange
      | { defaultBehavior?: boolean }
      | null
    >("textDocument/prepareRename", {
      textDocument: { uri },
      position: { line: line0, character: char0 },
    });
    if (!result) return null;
    if ("range" in result && result.range?.start) {
      return {
        placeholder: result.placeholder,
        line: result.range.start.line + 1,
        col: result.range.start.character + 1,
      };
    }
    if ("start" in result && result.start) {
      return {
        line: result.start.line + 1,
        col: result.start.character + 1,
      };
    }
    if ("defaultBehavior" in result && result.defaultBehavior) {
      return { line: line0 + 1, col: char0 + 1 };
    }
    return null;
  }

  async rename(
    relPath: string,
    line0: number,
    char0: number,
    newName: string,
  ): Promise<LspFileEditGroup[]> {
    const uri = this.toUri(relPath);
    if (!uri || !this.isReady()) return [];
    const result = await this.sendRequest<{
      changes?: Record<string, RawLspTextEdit[]>;
      documentChanges?: Array<{
        textDocument?: { uri?: string };
        edits?: RawLspTextEdit[];
      }>;
    } | null>("textDocument/rename", {
      textDocument: { uri },
      position: { line: line0, character: char0 },
      newName,
    });
    if (!result) return [];

    const byUri = new Map<string, LspTextEdit[]>();
    const appendEdits = (targetUri: string, rawEdits: RawLspTextEdit[]) => {
      const list = byUri.get(targetUri) ?? [];
      for (const edit of rawEdits) {
        if (!edit?.range?.start || !edit?.range?.end) continue;
        list.push({
          startLine: edit.range.start.line,
          startCol: edit.range.start.character,
          endLine: edit.range.end.line,
          endCol: edit.range.end.character,
          newText: edit.newText ?? "",
        });
      }
      byUri.set(targetUri, list);
    };

    if (result.changes) {
      for (const [targetUri, edits] of Object.entries(result.changes)) {
        if (Array.isArray(edits)) {
          appendEdits(targetUri, edits);
        }
      }
    }
    if (Array.isArray(result.documentChanges)) {
      for (const change of result.documentChanges) {
        const targetUri = change.textDocument?.uri;
        if (targetUri && Array.isArray(change.edits)) {
          appendEdits(targetUri, change.edits);
        }
      }
    }

    return Array.from(byUri.entries()).map(([targetUri, edits]) => ({
      path: this.fromUri(targetUri),
      uri: targetUri,
      edits,
    }));
  }
}
