import { Settings, X } from "lucide-react";
import type { UserSettings } from "../../lib/types";

interface SettingsModalProps {
  isOpen: boolean;
  settings: UserSettings;
  onUpdate: (next: UserSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ isOpen, settings, onUpdate, onClose }: SettingsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden">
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

        <div className="p-4 space-y-4 text-xs">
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
            </select>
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
