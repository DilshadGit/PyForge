import { Database, Play, RefreshCw, Table } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { DbQueryResponse, DbTableInfo } from "../../lib/types";

interface DatabasePanelProps {
  workspacePath: string | null;
}

export function DatabasePanel({ workspacePath }: DatabasePanelProps) {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [tables, setTables] = useState<DbTableInfo[]>([]);
  const [sql, setSql] = useState("SELECT name FROM sqlite_master WHERE type='table';");
  const [result, setResult] = useState<DbQueryResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshFiles = useCallback(async () => {
    if (!workspacePath) {
      setFiles([]);
      return;
    }
    setLoading(true);
    try {
      const list = await pyforgeApi.listDbFiles();
      setFiles(list);
      if (list.length > 0 && (!selectedFile || !list.includes(selectedFile))) {
        setSelectedFile(list[0]);
      }
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [selectedFile, workspacePath]);

  useEffect(() => {
    void refreshFiles();
  }, [refreshFiles]);

  useEffect(() => {
    if (!selectedFile) {
      setTables([]);
      return;
    }
    void pyforgeApi
      .listDbTables(selectedFile)
      .then(setTables)
      .catch(() => setTables([]));
  }, [selectedFile]);

  const runQuery = async (overrideSql?: string) => {
    const queryText = (overrideSql ?? sql).trim();
    if (!selectedFile || !queryText) return;
    setLoading(true);
    try {
      const res = await pyforgeApi.queryDb(selectedFile, queryText);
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

  if (!workspacePath) {
    return (
      <div className="p-4 text-xs text-[#6F7B94]">
        Open a workspace folder to inspect SQLite (<code>.db</code> / <code>.sqlite3</code>) databases.
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex text-xs">
      {/* Left: DB Files & Tables */}
      <div className="w-60 shrink-0 border-r border-[#252B3B] bg-[#12151E] flex flex-col">
        <div className="px-2.5 py-2 border-b border-[#252B3B] flex items-center gap-1.5">
          <Database className="h-3.5 w-3.5 text-amber-400 shrink-0" />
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
          <button
            type="button"
            title="Scan workspace for SQLite files"
            onClick={() => void refreshFiles()}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-1">
          {tables.length === 0 ? (
            <div className="px-3 py-3 text-[11px] text-[#6F7B94]">
              {selectedFile ? "No user tables found." : "No SQLite database selected."}
            </div>
          ) : (
            tables.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => {
                  const q = `SELECT * FROM "${t.name.replace(/"/g, '""')}" LIMIT 100;`;
                  setSql(q);
                  void runQuery(q);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#1C2130] flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-1.5 font-mono-code text-[#E6E9F0] truncate">
                  <Table className="h-3 w-3 text-amber-400/80 shrink-0" />
                  {t.name}
                </span>
                <span className="text-[10px] text-[#6F7B94] shrink-0">{t.row_count}</span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: Read-only Query & Results Table */}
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
          <button
            type="submit"
            disabled={!selectedFile || loading}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-[#0F1115] text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-40"
          >
            <Play className="h-3 w-3 fill-current" />
            Run SQL
          </button>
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
