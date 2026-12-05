import { Loader2, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { pyforgeApi } from "../../lib/api";

interface AiExplainModalProps {
  isOpen: boolean;
  initialErrorText: string;
  codeContext: string;
  onClose: () => void;
}

export function AiExplainModal({
  isOpen,
  initialErrorText,
  codeContext,
  onClose,
}: AiExplainModalProps) {
  const [provider, setProvider] = useState<"ollama" | "openai">("ollama");
  const [model, setModel] = useState("llama3.2");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [errorText, setErrorText] = useState(initialErrorText);
  const [explanation, setExplanation] = useState("");
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const activeError = errorText || initialErrorText;

  const handleExplain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeError.trim() || loading) return;
    setLoading(true);
    setErrMsg(null);
    setExplanation("");
    try {
      const res = await pyforgeApi.aiExplainError({
        error_text: activeError,
        code_context: codeContext,
        provider,
        model: model.trim() || (provider === "ollama" ? "llama3.2" : "gpt-4o-mini"),
        base_url: baseUrl.trim(),
        api_key: apiKey.trim(),
      });
      if (res.ok) {
        setExplanation(res.explanation);
      } else {
        setErrMsg(res.error || "AI explanation failed");
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-xl border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-4 py-3 border-b border-[#252B3B] flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#E6E9F0]">
            <Sparkles className="h-4 w-4 text-sky-400" />
            AI Error &amp; Traceback Explainer
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#23293A] text-[#8B95AB] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleExplain(e)} className="p-4 space-y-3 overflow-y-auto text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[#9AA5BE] mb-1">Provider</label>
              <select
                value={provider}
                onChange={(e) => {
                  const next = e.target.value as "ollama" | "openai";
                  setProvider(next);
                  setModel(next === "ollama" ? "llama3.2" : "gpt-4o-mini");
                }}
                className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 text-[#E6E9F0]"
              >
                <option value="ollama">Local Ollama</option>
                <option value="openai">OpenAI / Compatible</option>
              </select>
            </div>
            <div>
              <label className="block text-[#9AA5BE] mb-1">Model</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 font-mono-code text-[#E6E9F0]"
              />
            </div>
            <div>
              <label className="block text-[#9AA5BE] mb-1">
                {provider === "ollama" ? "Ollama URL (optional)" : "API Key"}
              </label>
              {provider === "ollama" ? (
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="http://127.0.0.1:11434"
                  className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 font-mono-code text-[#E6E9F0]"
                />
              ) : (
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 font-mono-code text-[#E6E9F0]"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block text-[#9AA5BE] mb-1">Traceback / Error</label>
            <textarea
              rows={4}
              value={activeError}
              onChange={(e) => setErrorText(e.target.value)}
              className="w-full rounded border border-[#2B3347] bg-[#0F1115] p-2.5 font-mono-code text-[11px] text-rose-200 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading || !activeError.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-sky-500 text-[#0F1115] font-semibold hover:bg-sky-400 disabled:opacity-40"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {loading ? "Analyzing..." : "Explain Error"}
            </button>
          </div>

          {errMsg && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2.5 text-rose-300">
              {errMsg}
            </div>
          )}

          {explanation && (
            <div className="rounded border border-[#252B3B] bg-[#0F1115] p-3 text-[#E6E9F0] whitespace-pre-wrap leading-relaxed">
              {explanation}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
