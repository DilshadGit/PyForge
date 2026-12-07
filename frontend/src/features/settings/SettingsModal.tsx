import { Download, Plus, RefreshCw, Server, Settings, ShieldAlert, Trash2, X } from "lucide-react";
import { useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type {
  CrashReportsResponse,
  KeymapPreset,
  LspServerConfig,
  LspServerStatusInfo,
  PluginTheme,
  ToolHealthItem,
  UpdateCheckResponse,
  UserSettings,
} from "../../lib/types";

interface SettingsModalProps {
  isOpen: boolean;
  settings: UserSettings;
  lspServers?: LspServerStatusInfo[];
  pluginThemes?: PluginTheme[];
  updateInfo?: UpdateCheckResponse | null;
  checkingUpdates?: boolean;
  onCheckUpdates?: () => Promise<void> | void;
  onInstallUpdate?: () => Promise<void> | void;
  installingUpdate?: boolean;
  updateProgress?: number | null;
  updateInstallMessage?: string | null;
  crashReports?: CrashReportsResponse | null;
  onRefreshCrashReports?: () => Promise<void> | void;
  onClearCrashReports?: () => Promise<void> | void;
  onUpdate: (next: UserSettings) => void;
  onSaveLspServers?: (servers: LspServerConfig[]) => Promise<void> | void;
  onClose: () => void;
}

export function SettingsModal({
  isOpen,
  settings,
  lspServers = [],
  pluginThemes = [],
  updateInfo = null,
  checkingUpdates = false,
  onCheckUpdates,
  onInstallUpdate,
  installingUpdate = false,
  updateProgress = null,
  updateInstallMessage = null,
  crashReports = null,
  onRefreshCrashReports,
  onClearCrashReports,
  onUpdate,
  onSaveLspServers,
  onClose,
}: SettingsModalProps) {
  const [showAddLsp, setShowAddLsp] = useState(false);
  const [newLang, setNewLang] = useState("");
  const [newCommand, setNewCommand] = useState("");
  const [newArgs, setNewArgs] = useState("--stdio");
  const [newExts, setNewExts] = useState("");
  const [savingLsp, setSavingLsp] = useState(false);
  const [showCrashLogs, setShowCrashLogs] = useState(false);
  const [toolsHealth, setToolsHealth] = useState<ToolHealthItem[] | null>(null);
  const [checkingTools, setCheckingTools] = useState(false);

  if (!isOpen) return null;

  const toConfig = (s: LspServerStatusInfo): LspServerConfig => ({
    language: s.language,
    command: s.command,
    args: s.args,
    extensions: s.extensions,
    enabled: s.enabled,
    builtin: s.builtin,
  });

  const handleToggleServer = async (language: string) => {
    if (!onSaveLspServers) return;
    setSavingLsp(true);
    try {
      const next = lspServers.map((s) =>
        s.language === language ? { ...toConfig(s), enabled: !s.enabled } : toConfig(s),
      );
      await onSaveLspServers(next);
    } finally {
      setSavingLsp(false);
    }
  };

  const handleDeleteServer = async (language: string) => {
    if (!onSaveLspServers) return;
    setSavingLsp(true);
    try {
      const next = lspServers.filter((s) => s.language !== language).map(toConfig);
      await onSaveLspServers(next);
    } finally {
      setSavingLsp(false);
    }
  };

  const handleAddServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveLspServers) return;
    const language = newLang.trim().toLowerCase();
    const command = newCommand.trim();
    if (!language || !command) return;

    const args = newArgs
      .split(/\s+/)
      .map((a) => a.trim())
      .filter(Boolean);
    const extensions = newExts
      .split(",")
      .map((ext) => ext.trim())
      .filter(Boolean)
      .map((ext) => (ext.startsWith(".") ? ext : `.${ext}`));

    setSavingLsp(true);
    try {
      const filtered = lspServers.filter((s) => s.language !== language).map(toConfig);
      await onSaveLspServers([
        ...filtered,
        {
          language,
          command,
          args,
          extensions,
          enabled: true,
          builtin: false,
        },
      ]);
      setNewLang("");
      setNewCommand("");
      setNewArgs("--stdio");
      setNewExts("");
      setShowAddLsp(false);
    } finally {
      setSavingLsp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[85vh] rounded-xl border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-[#252B3B] flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#E6E9F0]">
            <Settings className="h-4 w-4 text-amber-400" />
            PyForge Settings
          </div>
          <button
            type="button"
            aria-label="Close Settings"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#23293A] text-[#8B95AB] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs overflow-y-auto flex-1">
          {/* Format on Save */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-[#E6E9F0]">Ruff Format on Save</div>
              <div className="text-[11px] text-[#7E8AA3]">
                Automatically format Python files with Ruff when saving.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.format_on_save}
              aria-label="Toggle Format on Save"
              onClick={() =>
                onUpdate({ ...settings, format_on_save: !settings.format_on_save })
              }
              className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                settings.format_on_save
                  ? "border-amber-500/50 bg-amber-500/20 text-amber-300"
                  : "border-[#2B3347] bg-[#0F1115] text-[#6F7B94]"
              }`}
            >
              {settings.format_on_save ? "Enabled" : "Off"}
            </button>
          </div>

          {/* Auto-Save */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium text-[#E6E9F0]">Auto-Save Dirty Files</div>
              <div className="text-[11px] text-[#7E8AA3]">
                Save modified files automatically after you pause typing.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.auto_save}
              aria-label="Toggle Auto-Save"
              onClick={() => onUpdate({ ...settings, auto_save: !settings.auto_save })}
              className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                settings.auto_save
                  ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                  : "border-[#2B3347] bg-[#0F1115] text-[#6F7B94]"
              }`}
            >
              {settings.auto_save ? "Enabled" : "Off"}
            </button>
          </div>

          {/* Auto-Save Delay */}
          {settings.auto_save && (
            <div className="flex items-center justify-between gap-4 pl-2 border-l-2 border-amber-500/40">
              <label htmlFor="settings-autosave-delay" className="text-[#C5CDDE]">
                Auto-Save Delay (ms)
              </label>
              <input
                id="settings-autosave-delay"
                name="autoSaveDelayMs"
                type="number"
                min={300}
                max={10000}
                step={100}
                value={settings.auto_save_delay_ms}
                onChange={(e) => {
                  const val = Math.min(10000, Math.max(300, Number(e.target.value) || 1200));
                  onUpdate({ ...settings, auto_save_delay_ms: val });
                }}
                className="w-24 rounded border border-[#2B3347] bg-[#0F1115] px-2 py-1 text-right font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}

          {/* Editor Font Size */}
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="settings-font-size" className="font-medium text-[#E6E9F0]">
              Editor Font Size ({settings.font_size}px)
            </label>
            <input
              id="settings-font-size"
              name="editorFontSize"
              type="range"
              min={11}
              max={20}
              value={settings.font_size}
              onChange={(e) => onUpdate({ ...settings, font_size: Number(e.target.value) })}
              className="w-32 accent-amber-400"
            />
          </div>

          {/* Theme */}
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="settings-theme" className="font-medium text-[#E6E9F0]">
              Workbench Theme
            </label>
            <select
              id="settings-theme"
              name="workbenchTheme"
              value={settings.theme}
              onChange={(e) =>
                onUpdate({
                  ...settings,
                  theme: e.target.value as UserSettings["theme"],
                })
              }
              className="rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1 text-xs text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
            >
              <option value="minimal-forge-dark">Minimal Forge Dark</option>
              <option value="minimal-forge-light">Minimal Forge Light</option>
              {pluginThemes.map((pt) => (
                <option key={`${pt.plugin_id}:${pt.id}`} value={pt.id}>
                  {pt.name} (Plugin)
                </option>
              ))}
            </select>
          </div>

          {/* Keymap Preset */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <label htmlFor="settings-keymap" className="font-medium text-[#E6E9F0]">
                Editor Keymap Preset
              </label>
              <div className="text-[11px] text-[#7E8AA3]">
                Switch between Default, VS Code, PyCharm, or Vim keybindings.
              </div>
            </div>
            <select
              id="settings-keymap"
              name="keymapPreset"
              value={settings.keymap_preset}
              onChange={(e) =>
                onUpdate({
                  ...settings,
                  keymap_preset: e.target.value as KeymapPreset,
                })
              }
              className="rounded border border-[#2B3347] bg-[#0F1115] px-2.5 py-1 text-xs text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
            >
              <option value="default">Default (CodeMirror)</option>
              <option value="vscode">VS Code</option>
              <option value="pycharm">PyCharm</option>
              <option value="vim">Vim</option>
            </select>
          </div>

          {/* Multi-Language LSP Servers */}
          <div className="pt-3 border-t border-[#252B3B] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-medium text-[#E6E9F0]">
                <Server className="h-3.5 w-3.5 text-amber-400" />
                <span>Language Servers (LSP)</span>
              </div>
              {onSaveLspServers && (
                <button
                  type="button"
                  onClick={() => setShowAddLsp((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2B3347] bg-[#0F1115] text-[11px] text-[#C5CDDE] hover:text-amber-300 hover:border-amber-500/50"
                >
                  <Plus className="h-3 w-3" />
                  Add Server
                </button>
              )}
            </div>

            {showAddLsp && (
              <form
                onSubmit={(e) => void handleAddServer(e)}
                className="p-2.5 rounded-lg border border-[#252B3B] bg-[#0F1115] space-y-2"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newLang}
                    onChange={(e) => setNewLang(e.target.value)}
                    placeholder="Language ID (e.g. svelte)"
                    className="rounded border border-[#2B3347] bg-[#151821] px-2 py-1 text-[11px] text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newExts}
                    onChange={(e) => setNewExts(e.target.value)}
                    placeholder="Extensions (e.g. .svelte)"
                    className="rounded border border-[#2B3347] bg-[#151821] px-2 py-1 text-[11px] font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newCommand}
                    onChange={(e) => setNewCommand(e.target.value)}
                    placeholder="Command (e.g. svelteserver)"
                    className="rounded border border-[#2B3347] bg-[#151821] px-2 py-1 text-[11px] font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newArgs}
                    onChange={(e) => setNewArgs(e.target.value)}
                    placeholder="Args (e.g. --stdio)"
                    className="rounded border border-[#2B3347] bg-[#151821] px-2 py-1 text-[11px] font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAddLsp(false)}
                    className="px-2 py-1 rounded text-[11px] text-[#8B95AB] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingLsp || !newLang.trim() || !newCommand.trim()}
                    className="px-2.5 py-1 rounded bg-amber-500 text-[#0F1115] text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-40"
                  >
                    Save Server
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {lspServers.map((srv) => (
                <div
                  key={srv.language}
                  className="px-2.5 py-2 rounded-lg border border-[#252B3B] bg-[#0F1115] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[#E6E9F0] capitalize">
                        {srv.language}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] ${
                          srv.running
                            ? "bg-emerald-500/20 text-emerald-300"
                            : srv.available
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-[#1E2432] text-[#7E8AA3]"
                        }`}
                      >
                        {srv.running ? "Running" : srv.available ? "Installed" : "Not found"}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-code text-[#7E8AA3] truncate">
                      {srv.command} {srv.args.join(" ")} · {srv.extensions.join(", ") || "no exts"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onSaveLspServers && (
                      <button
                        type="button"
                        disabled={savingLsp}
                        onClick={() => void handleToggleServer(srv.language)}
                        className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                          srv.enabled
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "border-[#2B3347] bg-[#151821] text-[#6F7B94]"
                        }`}
                      >
                        {srv.enabled ? "On" : "Off"}
                      </button>
                    )}
                    {onSaveLspServers && !srv.builtin && (
                      <button
                        type="button"
                        disabled={savingLsp}
                        aria-label={`Remove ${srv.language} LSP`}
                        onClick={() => void handleDeleteServer(srv.language)}
                        className="p-1 rounded text-[#6F7B94] hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Updates & Crash Reporting */}
          <div className="pt-3 border-t border-[#252B3B] space-y-3">
            <div className="flex items-center gap-1.5 font-medium text-[#E6E9F0]">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              <span>Updates &amp; Crash Reporting</span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-[#E6E9F0]">Auto-Check for Updates</div>
                <div className="text-[11px] text-[#7E8AA3]">
                  Check GitHub Releases on startup for newer PyForge versions.
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onCheckUpdates && (
                  <button
                    type="button"
                    disabled={checkingUpdates}
                    onClick={() => void onCheckUpdates()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#2B3347] bg-[#0F1115] text-[11px] text-[#C5CDDE] hover:border-amber-500/50 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${checkingUpdates ? "animate-spin" : ""}`} />
                    Check Now
                  </button>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.auto_check_updates}
                  aria-label="Toggle Auto-Check Updates"
                  onClick={() =>
                    onUpdate({ ...settings, auto_check_updates: !settings.auto_check_updates })
                  }
                  className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                    settings.auto_check_updates
                      ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                      : "border-[#2B3347] bg-[#0F1115] text-[#6F7B94]"
                  }`}
                >
                  {settings.auto_check_updates ? "Enabled" : "Off"}
                </button>
              </div>
            </div>

            {updateInfo && (
              <div className="rounded-lg border border-[#252B3B] bg-[#0F1115] px-2.5 py-2 text-[11px] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9AA5BE]">
                    {updateInfo.update_available && updateInfo.latest_version
                      ? `Update available: v${updateInfo.latest_version} (current v${updateInfo.current_version})`
                      : updateInfo.error
                        ? `Update check offline (${updateInfo.error})`
                        : `Up to date (v${updateInfo.current_version})`}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {updateInfo.update_available && onInstallUpdate && (
                      <button
                        type="button"
                        disabled={installingUpdate}
                        onClick={() => void onInstallUpdate()}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 disabled:opacity-50 font-medium transition-colors"
                      >
                        <Download className="h-3 w-3" />
                        {installingUpdate
                          ? updateProgress !== null
                            ? `Installing ${updateProgress}%...`
                            : "Downloading..."
                          : "Upgrade & Restart"}
                      </button>
                    )}
                    {updateInfo.update_available && updateInfo.release_url && (
                      <a
                        href={updateInfo.release_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-amber-400 hover:underline font-medium shrink-0"
                      >
                        View Release
                      </a>
                    )}
                  </div>
                </div>
                {updateInstallMessage && (
                  <div className="text-[10px] text-[#8B95AB]">{updateInstallMessage}</div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-[#E6E9F0]">Opt-In Local Crash Reporting</div>
                <div className="text-[11px] text-[#7E8AA3]">
                  Record unhandled backend &amp; UI errors locally for troubleshooting.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.crash_reporting_enabled}
                aria-label="Toggle Opt-In Crash Reporting"
                onClick={() =>
                  onUpdate({
                    ...settings,
                    crash_reporting_enabled: !settings.crash_reporting_enabled,
                  })
                }
                className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                  settings.crash_reporting_enabled
                    ? "border-amber-500/50 bg-amber-500/20 text-amber-300"
                    : "border-[#2B3347] bg-[#0F1115] text-[#6F7B94]"
                }`}
              >
                {settings.crash_reporting_enabled ? "Enabled" : "Off"}
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#7E8AA3]">
              <span>
                Crash logs: {crashReports ? crashReports.reports.length : 0} recorded
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !showCrashLogs;
                    setShowCrashLogs(next);
                    if (next) void onRefreshCrashReports?.();
                  }}
                  className="px-2 py-0.5 rounded border border-[#2B3347] bg-[#0F1115] text-[#C5CDDE] hover:border-amber-500/50"
                >
                  {showCrashLogs ? "Hide Logs" : "View Logs"}
                </button>
                {onClearCrashReports && (crashReports?.reports.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => void onClearCrashReports()}
                    className="px-2 py-0.5 rounded border border-[#2B3347] bg-[#0F1115] text-rose-300 hover:border-rose-500/50"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {showCrashLogs && (
              <div className="max-h-36 overflow-y-auto rounded-lg border border-[#252B3B] bg-[#0F1115] p-2 space-y-1.5">
                {!crashReports || crashReports.reports.length === 0 ? (
                  <div className="text-[11px] text-[#6F7B94] italic">No crash reports recorded.</div>
                ) : (
                  crashReports.reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded border border-[#1E2432] bg-[#141822] px-2 py-1 text-[10px]"
                    >
                      <div className="flex items-center justify-between text-[#8B95AB]">
                        <span className="uppercase font-semibold text-rose-300">{rep.source}</span>
                        <span>{rep.timestamp}</span>
                      </div>
                      <div className="text-[#E6E9F0] font-mono-code truncate">{rep.message}</div>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="rounded-lg border border-[#252B3B] bg-[#11141B] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-[#E6E9F0]">System Tools Health Check</div>
                  <div className="text-[11px] text-[#6F7B94]">
                    Verify git, uv, ruff, basedpyright, pytest, debugpy, rg, docker, psql, and ollama.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checkingTools}
                  onClick={async () => {
                    setCheckingTools(true);
                    try {
                      setToolsHealth(await pyforgeApi.getToolsHealth());
                    } catch {
                      setToolsHealth([]);
                    } finally {
                      setCheckingTools(false);
                    }
                  }}
                  className="px-2.5 py-1 rounded border border-[#2B3347] bg-[#0F1115] text-[11px] text-[#C5CDDE] hover:text-white hover:border-amber-400/50 disabled:opacity-40"
                >
                  {checkingTools ? "Checking..." : "Check Tools"}
                </button>
              </div>
              {toolsHealth && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {toolsHealth.map((t) => (
                    <div
                      key={t.name}
                      title={t.available ? (t.version ?? "Installed") : t.hint}
                      className="flex items-center justify-between rounded border border-[#1E2432] bg-[#0F1115] px-2 py-1 text-[10px]"
                    >
                      <span className="font-mono-code text-[#E6E9F0]">{t.name}</span>
                      <span className={t.available ? "text-emerald-400" : "text-rose-400"}>
                        {t.available ? "OK" : "Missing"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 border-t border-[#252B3B] bg-[#11141B] flex items-center justify-between text-[11px] text-[#6F7B94]">
          <span>Saved automatically to local SQLite</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded bg-amber-500 text-[#0F1115] font-semibold hover:bg-amber-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
