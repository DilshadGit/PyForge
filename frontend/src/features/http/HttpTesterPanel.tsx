import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { HttpTestRequest, HttpTestResponse } from "../../lib/types";

export function HttpTesterPanel() {
  const [method, setMethod] = useState<HttpTestRequest["method"]>("GET");
  const [url, setUrl] = useState("http://127.0.0.1:8000/health");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<HttpTestResponse | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    try {
      const res = await pyforgeApi.executeHttpTest({
        method,
        url: url.trim(),
        headers: {},
        body,
      });
      setResponse(res);
    } catch (err) {
      setResponse({
        ok: false,
        status_code: null,
        elapsed_ms: 0,
        headers: {},
        body: "",
        error: err instanceof Error ? err.message : "Request failed",
      });
    } finally {
      setLoading(false);
    }
  };

  let formattedBody = response?.body ?? "";
  if (formattedBody) {
    try {
      formattedBody = JSON.stringify(JSON.parse(formattedBody), null, 2);
    } catch {
      // Keep raw text when not JSON
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col text-xs">
      <form
        onSubmit={(e) => void handleSend(e)}
        className="px-3 py-2 border-b border-[#252B3B] bg-[#13161E] flex items-center gap-2"
      >
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as HttpTestRequest["method"])}
          className="rounded border border-[#2B3347] bg-[#0F1115] px-2 py-1 font-mono-code font-semibold text-amber-300"
        >
          <option value="GET">GET</option>
          <option value="POST">POST</option>
          <option value="PUT">PUT</option>
          <option value="PATCH">PATCH</option>
          <option value="DELETE">DELETE</option>
        </select>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="http://127.0.0.1:8000/api/..."
          className="flex-1 rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1 font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !url.trim()}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-amber-500 text-[#0F1115] font-semibold hover:bg-amber-400 disabled:opacity-40"
        >
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
          Send
        </button>
      </form>

      <div className="flex-1 min-h-0 flex">
        {method !== "GET" && (
          <div className="w-1/3 border-r border-[#252B3B] flex flex-col p-2">
            <span className="text-[10px] uppercase tracking-wider text-[#8B95AB] mb-1">
              Request Body (JSON / Text)
            </span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder='{"key": "value"}'
              className="flex-1 rounded border border-[#2B3347] bg-[#0F1115] p-2 font-mono-code text-[11px] text-[#E6E9F0] resize-none focus:border-amber-400 focus:outline-none"
            />
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col p-2 overflow-auto">
          {response && (
            <div className="flex items-center gap-2 mb-1.5 text-[11px]">
              {response.status_code !== null && (
                <span
                  className={`px-2 py-0.5 rounded font-mono-code font-semibold ${
                    response.status_code < 400
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  HTTP {response.status_code}
                </span>
              )}
              <span className="text-[#8B95AB] font-mono-code">{response.elapsed_ms} ms</span>
            </div>
          )}

          {response && !response.ok ? (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-300">
              {response.error}
            </div>
          ) : response ? (
            <pre className="flex-1 rounded border border-[#252B3B] bg-[#0F1115] p-2.5 font-mono-code text-[11px] text-[#DDE3F0] overflow-auto whitespace-pre-wrap">
              {formattedBody || "(empty response body)"}
            </pre>
          ) : (
            <div className="text-[#5F6A82] p-1">
              Test FastAPI, Flask, or Django endpoints directly from PyForge.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
