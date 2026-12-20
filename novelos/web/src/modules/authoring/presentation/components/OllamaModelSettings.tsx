import { Loader2, RefreshCw, Wifi } from "lucide-react";
import type { OllamaModelScan } from "@/modules/authoring/domain/authoring.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function OllamaModelSettings({
  baseUrl,
  model,
  models,
  discovery,
  busy,
  onBaseUrlChange,
  onModelChange,
  onTest,
  onScan,
}: {
  baseUrl: string;
  model: string;
  models: string[];
  discovery: Pick<OllamaModelScan, "available" | "models" | "error"> | null;
  busy: string;
  onBaseUrlChange: (value: string) => void;
  onModelChange: (value: string) => void;
  onTest: () => void;
  onScan: () => void;
}) {
  const { t } = useUiLanguage();
  const selectedModelIsInstalled = models.includes(model);

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(14rem,0.55fr)_minmax(18rem,1fr)_auto] xl:items-end">
      <label className="grid gap-1.5">
        <span className="text-[11px] font-medium text-slate-500">{t("Địa chỉ Ollama", "Ollama address")}</span>
        <input
          value={baseUrl}
          onChange={(event) => onBaseUrlChange(event.target.value)}
          placeholder="http://127.0.0.1:11434"
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-emerald-300/50"
        />
      </label>
      <label className="grid gap-1.5">
        <span className="text-[11px] font-medium text-slate-500">{t("Mô hình", "Model")}</span>
        <select
          value={model}
          onChange={(event) => onModelChange(event.target.value)}
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-emerald-300/50"
        >
          {model && !selectedModelIsInstalled && (
            <option value={model}>
              {model}{discovery?.available ? ` (${t("chưa có trên máy", "not installed")})` : ` (${t("cấu hình hiện tại", "current setting")})`}
            </option>
          )}
          {models.map((installedModel) => (
            <option key={installedModel} value={installedModel}>{installedModel}</option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onTest}
          disabled={Boolean(busy)}
          className="inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
        >
          {busy === "ollama" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}
          {t("Kiểm tra", "Check")}
        </button>
        <button
          type="button"
          onClick={onScan}
          disabled={Boolean(busy)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
        >
          {busy === "ollama-scan" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {t("Quét mô hình", "Scan models")}
        </button>
      </div>
      <div className={`text-[11px] xl:col-span-3 ${discovery?.available ? "text-emerald-300" : "text-amber-300"}`}>
        {discovery?.available
          ? `Ollama online · ${models.length} model local tại ${baseUrl}`
          : (discovery?.error ?? t("Chưa quét địa chỉ Ollama hiện tại", "The current Ollama address has not been scanned"))}
      </div>
    </div>
  );
}
