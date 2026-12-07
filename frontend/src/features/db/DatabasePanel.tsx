import { Database, Download, Play, Plus, RefreshCw, Table, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { DbConnectionInfo, DbQueryResponse, DbTableInfo } from "../../lib/types";

interface DatabasePanelProps {
  workspacePath: string | null;
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function quotePgTable(fullName: string): string {
  return fullName
    .split(".")
    .map((part) => `"${part.replace(/"/g, '""')}"`)
    .join(".");
}

export function DatabasePanel({ workspacePath }: DatabasePanelProps) {
  const [engine, setEngine] = useState<"sqlite" | "postgres">("sqlite");
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [connections, setConnections] = useState<DbConnectionInfo[]>([]);
  const [selectedConnId, setSelectedConnId] = useState<string>("");
  const [showNewConn, setShowNewConn] = useState(false);
  const [newConnName, setNewConnName] = useState("Local Postgres");
  const [newConnDsn, setNewConnDsn] = useState("postgresql://postgres:postgres@127.0.0.1:5432/postgres");
  const [newConnSsl, setNewConnSsl] = useState("prefer");
  const [connStatus, setConnStatus] = useState<string | null>(null);
  const [allowWrite, setAllowWrite] = useState(false);

  const [tables, setTables] = useState<DbTableInfo[]>([]);
  const [sql, setSql] = useState("SELECT name FROM sqlite_master WHERE type='table';");
  const [result, setResult] = useState<DbQueryResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshSources = useCallback(async () => {
    if (!workspacePath) {
      setFiles([]);
      setConnections([]);
      return;
    }
    setLoading(true);
    try {
      const [fileList, connList] = await Promise.all([
        pyforgeApi.listDbFiles(),
        pyforgeApi.listDbConnections().catch(() => [] as DbConnectionInfo[]),
      ]);
      setFiles(fileList);
      if (fileList.length > 0 && (!selectedFile || !fileList.includes(selectedFile))) {
        setSelectedFile(fileList[0]);
      }
      setConnections(connList);
      if (connList.length > 0 && (!selectedConnId || !connList.some((c) => c.id === selectedConnId))) {
        setSelectedConnId(connList[0].id);
      }
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [selectedConnId, selectedFile, workspacePath]);

  useEffect(() => {
    void refreshSources();
  }, [refreshSources]);

  useEffect(() => {
    if (engine === "sqlite") {
      if (!selectedFile) {
        setTables([]);
        return;
      }
      void pyforgeApi
        .listDbTables(selectedFile)
        .then(setTables)
        .catch(() => setTables([]));
      return;
    }
    if (!selectedConnId) {
      setTables([]);
      return;
    }
    void pyforgeApi
      .listPostgresTables({ connection_id: selectedConnId })
      .then((list) => {
        setTables(list);
        setConnStatus(null);
      })
      .catch((err) => {
        setTables([]);
        setConnStatus(err instanceof Error ? err.message : "Failed to load tables");
      });
  }, [engine, selectedConnId, selectedFile]);

  const runQuery = async (overrideSql?: string) => {
    const queryText = (overrideSql ?? sql).trim();
    if (!queryText) return;
    if (engine === "sqlite" && !selectedFile) return;
    if (engine === "postgres" && !selectedConnId) return;
    setLoading(true);
    try {
      const res =
        engine === "sqlite"
          ? await pyforgeApi.queryDb(selectedFile, queryText)
          : await pyforgeApi.queryPostgres({
              connection_id: selectedConnId,
              sql: queryText,
              allow_write: allowWrite,
            });
      setResult(res);
    } catch (err) {
      setResult({
        ok: false,
        columns: [],
        rows: [],
        row_count: 0,
        error: err instanceof Error ? err.message : "Query failed",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveConnection = async () => {
    if (!newConnName.trim() || !newConnDsn.trim()) return;
    setLoading(true);
    setConnStatus(null);
    try {
      const testRes = await pyforgeApi.testPostgresConnection({
        dsn: newConnDsn.trim(),
        ssl_mode: newConnSsl,
      });
      const saved = await pyforgeApi.saveDbConnection(
        newConnName.trim(),
        newConnDsn.trim(),
        newConnSsl,
      );
      setShowNewConn(false);
      await refreshSources();
      setSelectedConnId(saved.id);
      setConnStatus(
        testRes.ok
          ? `Connected: ${testRes.server_version?.split(",")[0] ?? "PostgreSQL"}`
          : `Saved (test note: ${testRes.error ?? "unreachable"})`,
      );
    } catch (err) {
      setConnStatus(err instanceof Error ? err.message : "Failed to save connection");
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!result || !result.ok || result.columns.length === 0) return;
    const escapeCell = (val: string | number | boolean | null) => {
      if (val === null) return "";
      const s = String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      result.columns.map(escapeCell).join(","),
      ...result.rows.map((row) => row.map(escapeCell).join(",")),
    ];
    downloadBlob(lines.join("\n"), "query-results.csv", "text/csv;charset=utf-8");
  };

  const handleExportJson = () => {
    if (!result || !result.ok || result.columns.length === 0) return;
    const objects = result.rows.map((row) => {
      const obj: Record<string, string | number | boolean | null> = {};
      result.columns.forEach((col, i) => {
        obj[col] = row[i] ?? null;
      });
      return obj;
    });
    downloadBlob(JSON.stringify(objects, null, 2), "query-results.json", "application/json");
  };

  if (!workspacePath) {
    return (
      <div className="p-4 text-xs text-[#6F7B94]">
        Open a workspace folder to inspect SQLite (<code>.db</code> / <code>.sqlite3</code>) or PostgreSQL databases.
      </div>
    );
  }

  const activeConn = connections.find((c) => c.id === selectedConnId);

  return (
    <div className="flex-1 min-h-0 flex text-xs">
      {/* Left: Engine Switch, Sources & Tables */}
      <div className="w-64 shrink-0 border-r border-[#252B3B] bg-[#12151E] flex flex-col">
        <div className="px-2 py-1.5 border-b border-[#252B3B] flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setEngine("sqlite");
              setSql("SELECT name FROM sqlite_master WHERE type='table';");
              setResult(null);
            }}
            className={`flex-1 py-1 rounded text-[11px] font-medium ${
              engine === "sqlite"
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "text-[#8B95AB] hover:text-white"
            }`}
          >
            SQLite
          </button>
          <button
            type="button"
            onClick={() => {
              setEngine("postgres");
              setSql("SELECT version();");
              setResult(null);
            }}
            className={`flex-1 py-1 rounded text-[11px] font-medium ${
              engine === "postgres"
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "text-[#8B95AB] hover:text-white"
            }`}
          >
            PostgreSQL
          </button>
        </div>

        <div className="px-2.5 py-2 border-b border-[#252B3B] flex items-center gap-1.5">
          <Database className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          {engine === "sqlite" ? (
            <select
              value={selectedFile}
              onChange={(e) => setSelectedFile(e.target.value)}
              className="flex-1 min-w-0 rounded border border-[#2B3347] bg-[#0F1115] px-1.5 py-1 text-[11px] font-mono-code text-[#E6E9F0]"
            >
              {files.length === 0 ? (
                <option value="">No .db/.sqlite3 files</option>
              ) : (
                files.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))
              )}
            </select>
          ) : (
            <select
              value={selectedConnId}
              onChange={(e) => setSelectedConnId(e.target.value)}
              className="flex-1 min-w-0 rounded border border-[#2B3347] bg-[#0F1115] px-1.5 py-1 text-[11px] font-mono-code text-[#E6E9F0]"
            >
              {connections.length === 0 ? (
                <option value="">No Postgres connections</option>
              ) : (
                connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} [{c.source}]
                  </option>
                ))
              )}
            </select>
          )}
          {engine === "postgres" && (
            <button
              type="button"
              title="Add PostgreSQL connection"
              onClick={() => setShowNewConn((v) => !v)}
              className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white"
            >
              <Plus className="h-3 w-3" />
            </button>
          )}
          {engine === "postgres" && activeConn?.source === "saved" && (
            <button
              type="button"
              title="Delete saved connection"
              onClick={async () => {
                await pyforgeApi.deleteDbConnection(activeConn.id);
                await refreshSources();
              }}
              className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-rose-400"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            title="Refresh database sources"
            onClick={() => void refreshSources()}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {engine === "postgres" && showNewConn && (
          <div className="p-2 border-b border-[#252B3B] bg-[#0F1115] space-y-1.5">
            <input
              type="text"
              value={newConnName}
              onChange={(e) => setNewConnName(e.target.value)}
              placeholder="Connection Name"
              className="w-full rounded border border-[#2B3347] bg-[#141822] px-2 py-1 text-[11px] text-[#E6E9F0]"
            />
            <input
              type="text"
              value={newConnDsn}
              onChange={(e) => setNewConnDsn(e.target.value)}
              placeholder="postgresql://user:pass@host:5432/db"
              className="w-full rounded border border-[#2B3347] bg-[#141822] px-2 py-1 font-mono-code text-[10px] text-[#E6E9F0]"
            />
            <div className="flex items-center gap-1.5">
              <select
                value={newConnSsl}
                onChange={(e) => setNewConnSsl(e.target.value)}
                className="rounded border border-[#2B3347] bg-[#141822] px-1.5 py-1 text-[10px] text-[#E6E9F0]"
              >
                <option value="prefer">ssl: prefer</option>
                <option value="disable">ssl: disable</option>
                <option value="require">ssl: require</option>
              </select>
              <button
                type="button"
                onClick={() => void handleSaveConnection()}
                disabled={loading}
                className="flex-1 rounded bg-amber-500 text-[#0F1115] py-1 text-[11px] font-semibold hover:bg-amber-400"
              >
                Test &amp; Save
              </button>
            </div>
          </div>
        )}

        {engine === "postgres" && connStatus && (
          <div className="px-2.5 py-1.5 border-b border-[#252B3B] text-[10px] text-amber-300/90 break-words">
            {connStatus}
          </div>
        )}

        <div className="flex-1 overflow-y-auto py-1">
          {tables.length === 0 ? (
            <div className="px-3 py-3 text-[11px] text-[#6F7B94]">
              {engine === "sqlite"
                ? selectedFile
                  ? "No user tables found."
                  : "No SQLite database selected."
                : selectedConnId
                  ? "No tables loaded."
                  : "Add a PostgreSQL URL or use .env / Compose."}
            </div>
          ) : (
            tables.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => {
                  const ident =
                    engine === "sqlite"
                      ? `"${t.name.replace(/"/g, '""')}"`
                      : quotePgTable(t.name);
                  const q = `SELECT * FROM ${ident} LIMIT 100;`;
                  setSql(q);
                  void runQuery(q);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#1C2130] flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-1.5 font-mono-code text-[#E6E9F0] truncate">
                  <Table className="h-3 w-3 text-amber-400/80 shrink-0" />
                  {t.name}
                </span>
                {t.row_count > 0 && (
                  <span className="text-[10px] text-[#6F7B94] shrink-0">{t.row_count}</span>
                )}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: Query & Results Table */}
      <div className="flex-1 min-w-0 flex flex-col">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runQuery();
          }}
          className="px-3 py-2 border-b border-[#252B3B] flex items-center gap-2 bg-[#13161E]"
        >
          <input
            type="text"
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            placeholder="SELECT * FROM users LIMIT 50;"
            className="flex-1 rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1 font-mono-code text-[11px] text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
          />
          {engine === "postgres" && (
            <label className="inline-flex items-center gap-1 text-[10px] text-[#8B95AB] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allowWrite}
                onChange={(e) => setAllowWrite(e.target.checked)}
                className="accent-amber-500"
              />
              Write
            </label>
          )}
          <button
            type="submit"
            disabled={(engine === "sqlite" ? !selectedFile : !selectedConnId) || loading}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-[#0F1115] text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-40"
          >
            <Play className="h-3 w-3 fill-current" />
            Run SQL
          </button>
          {result?.ok && result.columns.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                title="Export results as CSV"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2B3347] text-[10px] text-[#C5CDDE] hover:text-white hover:border-amber-400/50"
              >
                <Download className="h-3 w-3" />
                CSV
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                title="Export results as JSON"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2B3347] text-[10px] text-[#C5CDDE] hover:text-white hover:border-amber-400/50"
              >
                <Download className="h-3 w-3" />
                JSON
              </button>
            </>
          )}
        </form>

        <div className="flex-1 overflow-auto p-2">
          {result && !result.ok && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-300">
              {result.error}
            </div>
          )}
          {result && result.ok && (
            <table className="w-full text-left border-collapse font-mono-code text-[11px]">
              <thead className="bg-[#151821] text-[#E6E9F0] sticky top-0">
                <tr>
                  {result.columns.map((col, idx) => (
                    <th key={idx} className="px-2.5 py-1.5 border border-[#252B3B] font-semibold">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#171B26]">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-2.5 py-1 border border-[#1E2432] text-[#C5CDDE] max-w-xs truncate"
                      >
                        {cell === null ? <span className="text-[#5F6A82]">NULL</span> : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!result && (
            <div className="text-[#5F6A82] p-2">
              Select a table on the left or run a read-only <code>SELECT</code> query.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
