import { ArrowUpCircle, Download, FileDown, Loader2, Package, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { CatalogPackageInfo, EnvPackageInfo, StackPresetInfo } from "../../lib/types";

interface PackagesPanelProps {
  activeEnvExecutable: string | null;
  onNotify: (message: string, isError?: boolean) => void;
}

export function PackagesPanel({ activeEnvExecutable, onNotify }: PackagesPanelProps) {
  const [tab, setTab] = useState<"catalog" | "stacks" | "installed">("catalog");
  const [catalog, setCatalog] = useState<CatalogPackageInfo[]>([]);
  const [presets, setPresets] = useState<StackPresetInfo[]>([]);
  const [installed, setInstalled] = useState<EnvPackageInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [customSpec, setCustomSpec] = useState("");
  const [busyPkg, setBusyPkg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, presetRes, pkgRes] = await Promise.all([
        pyforgeApi.listEnvCatalog(),
        pyforgeApi.listEnvPresets().catch(() => [] as StackPresetInfo[]),
        pyforgeApi.listEnvPackages(),
      ]);
      setCatalog(catRes);
      setPresets(presetRes);
      setInstalled(pkgRes.packages);
    } catch {
      setCatalog([]);
      setPresets([]);
      setInstalled([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [activeEnvExecutable, refresh]);

  const runAction = async (
    pkg: string,
    action: "install" | "upgrade" | "uninstall",
  ) => {
    const spec = pkg.trim();
    if (!spec || busyPkg) return;
    setBusyPkg(spec);
    try {
      const res =
        action === "install"
          ? await pyforgeApi.installEnvPackage(spec)
          : action === "upgrade"
            ? await pyforgeApi.upgradeEnvPackage(spec)
            : await pyforgeApi.uninstallEnvPackage(spec);
      if (res.ok) {
        const past =
          action === "install" ? "Installed" : action === "upgrade" ? "Upgraded" : "Uninstalled";
        onNotify(`${past} ${res.package}`);
        if (action === "install" && spec === customSpec.trim()) {
          setCustomSpec("");
        }
        await refresh();
      } else {
        onNotify(res.output || `Failed to ${action} ${res.package}`, true);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `Package ${action} failed`, true);
    } finally {
      setBusyPkg(null);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q),
    );
  }, [catalog, query]);

  const filteredInstalled = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return installed;
    return installed.filter((pkg) => pkg.name.toLowerCase().includes(q));
  }, [installed, query]);

  return (
    <aside className="w-64 shrink-0 border-r border-[#252B3B] bg-[#141720] flex flex-col select-none">
      <div className="h-9 px-3 border-b border-[#252B3B] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA5BE] flex items-center gap-1.5">
          <Package className="h-3.5 w-3.5 text-amber-400" />
          Python Packages
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Export requirements.txt to workspace"
            onClick={() => {
              void pyforgeApi
                .exportRequirements()
                .then((res) => onNotify(`Exported ${res.count} packages to ${res.path}`))
                .catch((err) =>
                  onNotify(
                    err instanceof Error ? err.message : "Open a workspace to export requirements.txt",
                    true,
                  ),
                );
            }}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-amber-300"
          >
            <FileDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Refresh packages"
            onClick={() => void refresh()}
            className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="p-2 border-b border-[#252B3B] space-y-2">
        <div className="flex items-center gap-1 bg-[#0F1115] p-0.5 rounded border border-[#252B3B] text-[11px]">
          <button
            type="button"
            onClick={() => setTab("catalog")}
            className={`flex-1 py-1 rounded font-medium transition-colors ${
              tab === "catalog" ? "bg-[#222838] text-amber-300" : "text-[#8B95AB] hover:text-white"
            }`}
          >
            Library ({catalog.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("stacks")}
            className={`flex-1 py-1 rounded font-medium transition-colors ${
              tab === "stacks"
                ? "bg-[#222838] text-amber-300"
                : "text-[#8B95AB] hover:text-white"
            }`}
          >
            Stacks ({presets.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("installed")}
            className={`flex-1 py-1 rounded font-medium transition-colors ${
              tab === "installed"
                ? "bg-[#222838] text-amber-300"
                : "text-[#8B95AB] hover:text-white"
            }`}
          >
            Installed ({installed.length})
          </button>
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search packages..."
          className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2 py-1 text-[11px] text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none"
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(customSpec, "install");
          }}
          className="flex gap-1"
        >
          <input
            type="text"
            value={customSpec}
            onChange={(e) => setCustomSpec(e.target.value)}
            placeholder="pip install <pkg>..."
            className="flex-1 min-w-0 rounded border border-[#2B3347] bg-[#0F1115] px-2 py-1 text-[11px] font-mono-code text-[#E6E9F0] placeholder:text-[#525C73] focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!customSpec.trim() || busyPkg !== null}
            className="px-2 py-1 rounded bg-amber-500 text-[#0F1115] text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-40"
          >
            {busyPkg && busyPkg === customSpec.trim() ? "..." : "Add"}
          </button>
        </form>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {tab === "stacks" ? (
          presets.length === 0 ? (
            <div className="px-3 py-4 text-xs text-[#6F7B94]">No stack presets available.</div>
          ) : (
            presets.map((preset) => {
              const isBusy = busyPkg === `preset:${preset.id}`;
              return (
                <div
                  key={preset.id}
                  className="px-3 py-2.5 border-b border-[#1D2230] hover:bg-[#191E2B] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#E6E9F0] truncate">
                        {preset.name}
                      </div>
                      <span className="text-[10px] text-[#6F7B94]">{preset.category}</span>
                    </div>
                    <button
                      type="button"
                      disabled={busyPkg !== null}
                      onClick={async () => {
                        setBusyPkg(`preset:${preset.id}`);
                        try {
                          const res = await pyforgeApi.installEnvPreset(preset.id);
                          if (res.ok) {
                            onNotify(`Installed ${preset.name} stack`);
                            await refresh();
                          } else {
                            onNotify(res.output || `Failed to install ${preset.name}`, true);
                          }
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : "Stack install failed", true);
                        } finally {
                          setBusyPkg(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 text-[10px] disabled:opacity-40 shrink-0"
                    >
                      {isBusy ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Download className="h-2.5 w-2.5" />}
                      Install Stack
                    </button>
                  </div>
                  <p className="text-[11px] text-[#8B95AB] leading-snug">{preset.description}</p>
                  <div className="flex flex-wrap gap-1">
                    {preset.packages.map((pkg) => (
                      <span
                        key={pkg}
                        className="px-1.5 py-0.5 rounded bg-[#0F1115] border border-[#252B3B] font-mono-code text-[10px] text-[#9AA4B8]"
                      >
                        {pkg}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })
          )
        ) : tab === "catalog" ? (
          filteredCatalog.length === 0 ? (
            <div className="px-3 py-4 text-xs text-[#6F7B94]">No matching packages.</div>
          ) : (
            filteredCatalog.map((item) => {
              const isBusy = busyPkg === item.name;
              return (
                <div
                  key={item.name}
                  className="px-3 py-2 border-b border-[#1D2230] hover:bg-[#191E2B] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-code font-semibold text-[#E6E9F0] truncate">
                      {item.name}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#202636] text-[#8B95AB] shrink-0">
                      {item.category}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#8B95AB] leading-snug">{item.description}</p>
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[10px] font-mono-code text-emerald-300/80">
                      {item.installed ? `v${item.installed_version}` : "Not installed"}
                    </span>
                    <div className="flex items-center gap-1">
                      {item.installed ? (
                        <>
                          <button
                            type="button"
                            disabled={busyPkg !== null}
                            onClick={() => void runAction(item.name, "upgrade")}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#2B3347] bg-[#1C202C] text-[10px] text-amber-300 hover:border-amber-500/60 disabled:opacity-40"
                            title={`Upgrade ${item.name}`}
                          >
                            {isBusy ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            ) : (
                              <ArrowUpCircle className="h-2.5 w-2.5" />
                            )}
                            Upgrade
                          </button>
                          {item.name !== "pip" && (
                            <button
                              type="button"
                              disabled={busyPkg !== null}
                              onClick={() => void runAction(item.name, "uninstall")}
                              className="p-1 rounded border border-[#2B3347] bg-[#1C202C] text-[#8B95AB] hover:text-rose-300 disabled:opacity-40"
                              title={`Uninstall ${item.name}`}
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={busyPkg !== null}
                          onClick={() => void runAction(item.name, "install")}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[10px] text-amber-300 hover:bg-amber-500/25 disabled:opacity-40"
                        >
                          {isBusy ? (
                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          ) : (
                            <Download className="h-2.5 w-2.5" />
                          )}
                          Install
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )
        ) : filteredInstalled.length === 0 ? (
          <div className="px-3 py-4 text-xs text-[#6F7B94]">
            {loading ? "Loading installed packages..." : "No installed packages found."}
          </div>
        ) : (
          filteredInstalled.map((pkg) => {
            const isBusy = busyPkg === pkg.name;
            return (
              <div
                key={pkg.name}
                className="px-3 py-1.5 border-b border-[#1D2230] hover:bg-[#191E2B] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-mono-code text-[#E6E9F0] truncate">{pkg.name}</div>
                  <div className="text-[10px] font-mono-code text-[#6F7B94]">{pkg.version}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busyPkg !== null}
                    onClick={() => void runAction(pkg.name, "upgrade")}
                    className="p-1 rounded border border-[#2B3347] bg-[#1C202C] text-amber-300 hover:border-amber-500/60 disabled:opacity-40"
                    title={`Upgrade ${pkg.name}`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ArrowUpCircle className="h-3 w-3" />
                    )}
                  </button>
                  {pkg.name.toLowerCase() !== "pip" && (
                    <button
                      type="button"
                      disabled={busyPkg !== null}
                      onClick={() => void runAction(pkg.name, "uninstall")}
                      className="p-1 rounded border border-[#2B3347] bg-[#1C202C] text-[#8B95AB] hover:text-rose-300 disabled:opacity-40"
                      title={`Uninstall ${pkg.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
