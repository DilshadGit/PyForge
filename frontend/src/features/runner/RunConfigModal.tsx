import { Play, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { RunConfig, RunConfigUpsertRequest, RunMode } from "../../lib/types";

interface RunConfigModalProps {
  isOpen: boolean;
  configs: RunConfig[];
  selectedConfigId: string | null;
  defaultTarget: string;
  onSelectConfig: (id: string | null) => void;
  onSaveConfig: (payload: RunConfigUpsertRequest) => Promise<RunConfig | null>;
  onDeleteConfig: (id: string) => Promise<void>;
  onRunConfig: (config: RunConfig) => void;
  onClose: () => void;
}

export function RunConfigModal({
  isOpen,
  configs,
  selectedConfigId,
  defaultTarget,
  onSelectConfig,
  onSaveConfig,
  onDeleteConfig,
  onRunConfig,
  onClose,
}: RunConfigModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<RunMode>("file");
  const [target, setTarget] = useState(defaultTarget);
  const [argsText, setArgsText] = useState("");
  const [cwd, setCwd] = useState("");
  const [envFile, setEnvFile] = useState(".env");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const active = configs.find((c) => c.id === selectedConfigId) ?? configs[0] ?? null;
    if (active) {
      setEditingId(active.id);
      setName(active.name);
      setMode(active.mode);
      setTarget(active.target);
      setArgsText(active.args.join(" "));
      setCwd(active.cwd ?? "");
      setEnvFile(active.env_file ?? "");
    } else {
      setEditingId(null);
      setName("Run App");
      setMode("file");
      setTarget(defaultTarget || "main.py");
      setArgsText("");
      setCwd("");
      setEnvFile(".env");
    }
  }, [isOpen, selectedConfigId, configs, defaultTarget]);

  if (!isOpen) return null;

  const startNew = () => {
    setEditingId(null);
    setName("New Configuration");
    setMode("file");
    setTarget(defaultTarget || "main.py");
    setArgsText("");
    setCwd("");
    setEnvFile(".env");
  };

  const loadIntoForm = (cfg: RunConfig) => {
    setEditingId(cfg.id);
    setName(cfg.name);
    setMode(cfg.mode);
    setTarget(cfg.target);
    setArgsText(cfg.args.join(" "));
    setCwd(cfg.cwd ?? "");
    setEnvFile(cfg.env_file ?? "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !target.trim()) return;
    const args = argsText
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const saved = await onSaveConfig({
        id: editingId,
        name: name.trim(),
        mode,
        target: target.trim(),
        args,
        cwd: cwd.trim() || null,
        env_file: envFile.trim() || null,
      });
      if (saved) {
        setEditingId(saved.id);
        onSelectConfig(saved.id);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-[#252B3B] flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#E6E9F0]">
            <SlidersHorizontal className="h-4 w-4 text-amber-400" />
            Run Configurations &amp; .env Loader
          </div>
          <button
            type="button"
            aria-label="Close Run Configurations"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#23293A] text-[#8B95AB] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-[340px]">
          {/* Left Saved Configs List */}
          <div className="w-56 border-r border-[#252B3B] bg-[#11141B] p-2 flex flex-col gap-1">
            <button
              type="button"
              onClick={startNew}
              className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-dashed border-[#2B3347] text-xs text-amber-300 hover:border-amber-500/50 hover:bg-[#191E2B]"
            >
              <Plus className="h-3.5 w-3.5" />
              New Config
            </button>

            <div className="flex-1 overflow-y-auto space-y-1 mt-1">
              {configs.length === 0 ? (
                <div className="px-2 py-3 text-[11px] text-[#6F7B94]">
                  No saved run configurations yet.
                </div>
              ) : (
                configs.map((cfg) => (
                  <div
                    key={cfg.id}
                    className={`flex items-center justify-between gap-1 rounded px-2 py-1.5 text-xs ${
                      editingId === cfg.id
                        ? "bg-amber-500/15 border border-amber-500/40 text-amber-200"
                        : "hover:bg-[#191E2B] text-[#C5CDDE] border border-transparent"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => loadIntoForm(cfg)}
                      className="flex-1 text-left truncate"
                    >
                      <div className="font-medium truncate">{cfg.name}</div>
                      <div className="text-[10px] font-mono-code text-[#7E8AA3] truncate">
                        {cfg.mode}: {cfg.target}
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Delete configuration"
                      onClick={() => void onDeleteConfig(cfg.id)}
                      className="p-1 rounded text-[#6F7B94] hover:text-rose-300 shrink-0"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Config Editor Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 p-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[#9AA5BE] font-medium">Name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="API Server"
                  className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9AA5BE] font-medium">Mode</span>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as RunMode)}
                  className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                >
                  <option value="file">Python File</option>
                  <option value="module">Python Module (-m)</option>
                  <option value="pytest">Pytest Target</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[#9AA5BE] font-medium">
                {mode === "module" ? "Module Name" : "Target Path"}
              </span>
              <input
                type="text"
                required
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={mode === "module" ? "uvicorn" : "app.py"}
                className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[#9AA5BE] font-medium">CLI Arguments</span>
              <input
                type="text"
                value={argsText}
                onChange={(e) => setArgsText(e.target.value)}
                placeholder="--port 8000 --reload"
                className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[#9AA5BE] font-medium">Working Directory (optional)</span>
                <input
                  type="text"
                  value={cwd}
                  onChange={(e) => setCwd(e.target.value)}
                  placeholder="backend"
                  className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9AA5BE] font-medium">.env File (optional)</span>
                <input
                  type="text"
                  value={envFile}
                  onChange={(e) => setEnvFile(e.target.value)}
                  placeholder=".env"
                  className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1.5 font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                />
              </label>
            </div>

            <div className="pt-3 flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="px-3 py-1.5 rounded border border-[#2B3347] bg-[#1C202C] text-[#E6E9F0] hover:border-amber-500/50 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Config"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    const current = configs.find((c) => c.id === editingId);
                    if (current) {
                      onRunConfig(current);
                      onClose();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 text-[#0F1115] font-semibold hover:bg-amber-400"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Run Now
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
