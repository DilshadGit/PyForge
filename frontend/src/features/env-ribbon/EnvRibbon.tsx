import { Check, ChevronUp, Cpu, Package, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pyforgeApi } from "../../lib/api";
import type { EnvPackageInfo, PythonEnvInfo } from "../../lib/types";

interface EnvRibbonProps {
  envs: PythonEnvInfo[];
  onSelectEnv: (executable: string) => void;
  onNotify?: (message: string, isError?: boolean) => void;
}

export function EnvRibbon({ envs, onSelectEnv, onNotify }: EnvRibbonProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"envs" | "packages">("envs");
  const [packages, setPackages] = useState<EnvPackageInfo[]>([]);
  const [loadingPkgs, setLoadingPkgs] = useState(false);
  const [pkgFilter, setPkgFilter] = useState("");
  const [installSpec, setInstallSpec] = useState("");
  const [installing, setInstalling] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const active = envs.find((e) => e.is_active) ?? envs[0] ?? null;

  const refreshPackages = useCallback(async () => {
    setLoadingPkgs(true);
    try {
      const res = await pyforgeApi.listEnvPackages();
      setPackages(res.packages);
    } catch {
      setPackages([]);
    } finally {
      setLoadingPkgs(false);
    }
  }, []);

  useEffect(() => {
    if (open && tab === "packages") {
      void refreshPackages();
    }
  }, [open, tab, active?.executable, refreshPackages]);

  const filteredPackages = useMemo(() => {
    const q = pkgFilter.trim().toLowerCase();
    if (!q) return packages;
    return packages.filter((p) => p.name.toLowerCase().includes(q));
  }, [packages, pkgFilter]);

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    const spec = installSpec.trim();
    if (!spec) return;
    setInstalling(true);
    try {
      const res = await pyforgeApi.installEnvPackage(spec);
      if (res.ok) {
        onNotify?.(`Installed ${res.package}`);
        setInstallSpec("");
        await refreshPackages();
      } else {
        onNotify?.(res.output || `Failed to install ${res.package}`, true);
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : "Install failed", true);
    } finally {
      setInstalling(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div ref={popoverRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#222838] text-xs text-[#D5DCEB] transition-colors"
        title={active ? `Active Python: ${active.executable}` : "Select Python Environment"}
      >
        <span className="h-2 w-2 rounded-full bg-amber-400" />
        <Cpu className="h-3 w-3 text-amber-400" />
        <span className="font-medium">
          {active ? `Python ${active.version}` : "No Python Env"}
        </span>
        {active && <span className="text-[#8B95AB]">· {active.name}</span>}
        <ChevronUp className="h-3 w-3 text-[#6F7B94]" />
      </button>

      {open && (
        <div className="absolute bottom-8 left-0 z-50 w-80 rounded-lg border border-[#2A3144] bg-[#151821] shadow-2xl overflow-hidden">
          <div className="px-2 py-1.5 border-b border-[#252B3B] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTab("envs")}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                  tab === "envs"
                    ? "bg-amber-500/20 text-amber-300"
                    : "text-[#8B95AB] hover:text-white"
                }`}
              >
                Interpreters ({envs.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("packages")}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                  tab === "packages"
                    ? "bg-amber-500/20 text-amber-300"
                    : "text-[#8B95AB] hover:text-white"
                }`}
              >
                <Package className="h-3 w-3" />
                Packages
              </button>
            </div>
            {tab === "packages" && (
              <button
                type="button"
                title="Refresh installed packages"
                onClick={() => void refreshPackages()}
                className="p-1 rounded hover:bg-[#1E2432] text-[#8B95AB] hover:text-white"
              >
                <RefreshCw className={`h-3 w-3 ${loadingPkgs ? "animate-spin" : ""}`} />
              </button>
            )}
          </div>

          {tab === "envs" ? (
            <div className="max-h-64 overflow-y-auto py-1">
              {envs.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[#6F7B94]">
                  No Python interpreters detected yet.
                </div>
              ) : (
                envs.map((env) => (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => {
                      onSelectEnv(env.executable);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-start justify-between gap-2 hover:bg-[#1E2432] transition-colors ${
                      env.is_active ? "bg-amber-500/10" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-medium text-[#E6E9F0]">
                        <span>Python {env.version}</span>
                        <span className="px-1.5 py-0.2 rounded bg-[#23293A] text-[10px] uppercase text-amber-300">
                          {env.kind}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#8B95AB] truncate">{env.name}</div>
                      <div className="text-[10px] text-[#5F6A82] font-mono-code truncate">
                        {env.executable}
                      </div>
                    </div>
                    {env.is_active && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
                    )}
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="p-2 border-b border-[#252B3B] space-y-1.5">
                <input
                  type="text"
                  value={pkgFilter}
                  onChange={(e) => setPkgFilter(e.target.value)}
                  placeholder={`Filter ${packages.length} installed packages...`}
                  className="w-full rounded border border-[#2B3347] bg-[#0F1115] px-2 py-1 text-xs text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                />
                <form onSubmit={(e) => void handleInstall(e)} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={installSpec}
                    onChange={(e) => setInstallSpec(e.target.value)}
                    placeholder="pip install (e.g. httpx)"
                    className="flex-1 rounded border border-[#2B3347] bg-[#0F1115] px-2 py-1 text-xs font-mono-code text-[#E6E9F0] focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={installing || !installSpec.trim()}
                    className="px-2.5 py-1 rounded bg-amber-500 text-[#0F1115] text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-40"
                  >
                    {installing ? "..." : "Install"}
                  </button>
                </form>
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-[#1A1F2B]">
                {loadingPkgs && packages.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-[#6F7B94]">Loading packages...</div>
                ) : filteredPackages.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-[#6F7B94]">No matching packages.</div>
                ) : (
                  filteredPackages.map((pkg) => (
                    <div
                      key={pkg.name}
                      className="px-3 py-1.5 flex items-center justify-between text-xs"
                    >
                      <span className="font-mono-code text-[#E6E9F0] truncate">{pkg.name}</span>
                      <span className="font-mono-code text-[11px] text-[#7E8AA3] shrink-0">
                        {pkg.version}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
