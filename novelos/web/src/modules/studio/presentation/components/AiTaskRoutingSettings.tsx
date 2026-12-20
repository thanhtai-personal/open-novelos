import { Bot, Loader2, RefreshCw, RotateCcw, Save } from "lucide-react";
import { AI_ROUTE_META, NOVEL_OS_MODEL_POOL, type AiRoutingMap, type NovelOsLocalModel } from "@/modules/studio/domain/ai-routing";
import { useAiTaskRoutingSettings } from "@/modules/studio/presentation/hooks/useAiTaskRoutingSettings";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { LoadingView } from "@/shared/presentation/LoadingView";

function shortModel(model: string) {
  if (model.includes("EVA-Qwen2.5")) return "EVA Qwen2.5 14B";
  if (model.includes("HighIQ")) return "Qwen3.5 HighIQ 9B";
  return "Qwen3.5 InkOS 9B";
}

export function AiTaskRoutingSettings({
  projectId,
  onSaved,
  remoteProjectId,
}: {
  projectId: string;
  remoteProjectId?: string | null;
  onSaved?: (next: { baseUrl: string; routes: AiRoutingMap }) => void | Promise<void>;
}) {
  const { t } = useUiLanguage();
  const routing = useAiTaskRoutingSettings(projectId, onSaved, remoteProjectId);

  if (routing.query.isLoading && !routing.query.data) {
    return <LoadingView className="min-h-[28rem] border-y border-border/70" message={t("Đang tải cấu hình định tuyến AI…", "Loading AI routing settings…")} />;
  }

  return (
    <section className="border-y border-border/70 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Bot className="h-4 w-4 shrink-0 text-emerald-300" /> {t("Định tuyến AI · 3 mô hình cục bộ", "AI routing · 3 local models")}
            <InstructionView
              title={t("Cách NovelOS phân luồng mô hình", "How NovelOS routes models")}
              tooltip={t("HighIQ ưu tiên cấu trúc và kiểm tra, EVA ưu tiên chính văn, InkOS ưu tiên tính liền mạch; có thể đổi theo từng tác vụ.", "HighIQ is preferred for structure/review, EVA for prose, InkOS for continuity; each task can override this.")}
              tone="help"
            >
              {t("Định tuyến chỉ chọn mô hình và ngữ cảnh cho từng loại tác vụ; không thay đổi canon hay đồ thị.", "Routing only selects model/context per task type; it does not change canon or the graph.")}
            </InstructionView>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={routing.restoreOptimal} disabled={Boolean(routing.busy)} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-700 px-3 text-xs text-slate-300 hover:bg-slate-800/60 disabled:opacity-40">
            <RotateCcw className="h-3.5 w-3.5" /> {t("Mặc định tối ưu", "Optimal defaults")}
          </button>
          <button type="button" onClick={() => void routing.save()} disabled={Boolean(routing.busy)} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-indigo-500 px-3 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-40">
            {routing.busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} {t("Lưu định tuyến", "Save routing")}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-y border-slate-800 py-3 text-xs">
        <span className={routing.online ? "text-emerald-300" : "text-amber-300"}>{routing.online ? "Ollama online" : "Ollama offline"}</span>
        <input value={routing.baseUrl} onChange={(event) => routing.setBaseUrl(event.target.value)} aria-label={t("Địa chỉ Ollama", "Ollama address")} className="min-w-52 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-300 outline-none focus:border-emerald-300/50" />
        <button type="button" onClick={() => void routing.scan()} disabled={Boolean(routing.busy)} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-700 px-3 text-slate-300 hover:bg-slate-800/60 disabled:opacity-40">
          {routing.busy === "scan" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} {t("Quét", "Scan")}
        </button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {NOVEL_OS_MODEL_POOL.map((model) => (
          <div key={model} className="min-w-0 border-l-2 border-slate-800 px-3 py-2 hover:border-slate-700 hover:bg-slate-900/30">
            <div className="truncate text-xs text-slate-300">{shortModel(model)}</div>
            <div className={`mt-1 text-[11px] ${routing.installedSet.has(model) ? "text-emerald-400" : "text-amber-400"}`}>
              {routing.installedSet.has(model) ? t("Đã cài", "Installed") : t("Chưa thấy trong Ollama", "Not found in Ollama")}
            </div>
          </div>
        ))}
      </div>

      <details className="mt-3 border-y border-slate-800 py-3">
        <summary className="cursor-pointer text-xs font-medium text-slate-400">{t("Tùy chỉnh từng hành động", "Per-action customization")} · {AI_ROUTE_META.length} {t("tác vụ", "tasks")}</summary>
        <div className="mt-3 grid gap-2">
          {AI_ROUTE_META.map(({ key, label, labelEn, hint, hintEn }) => {
            const row = routing.routes[key];
            return (
              <div key={key} className="grid gap-2 border-b border-slate-800/80 py-2.5 lg:grid-cols-[minmax(10rem,.7fr)_minmax(18rem,1.7fr)_7rem_6rem] lg:items-center">
                <div><div className="text-xs font-medium text-slate-300">{t(label, labelEn)}</div><div className="text-[11px] text-slate-600">{t(hint, hintEn)}</div></div>
                <select value={row.model} onChange={(event) => routing.setRoutes({ ...routing.routes, [key]: { ...row, model: event.target.value as NovelOsLocalModel } })} className="min-w-0 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-300 outline-none focus:border-emerald-300/50">
                  {NOVEL_OS_MODEL_POOL.map((model) => <option key={model} value={model}>{shortModel(model)}</option>)}
                </select>
                <input aria-label={`${t(label, labelEn)} · ${t("cửa sổ ngữ cảnh", "context window")}`} type="number" min={2048} max={65536} step={1024} value={row.numCtx} onChange={(event) => routing.setRoutes({ ...routing.routes, [key]: { ...row, numCtx: Number(event.target.value) } })} className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs outline-none focus:border-emerald-300/50" />
                <input aria-label={`${t(label, labelEn)} · ${t("độ sáng tạo", "temperature")}`} type="number" min={0} max={2} step={0.05} value={row.temperature} onChange={(event) => routing.setRoutes({ ...routing.routes, [key]: { ...row, temperature: Number(event.target.value) } })} className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs outline-none focus:border-emerald-300/50" />
              </div>
            );
          })}
        </div>
      </details>
      <InlineNotice show={Boolean(routing.notice)} visibleClassName="mt-3">
        {routing.notice}
      </InlineNotice>
    </section>
  );
}
