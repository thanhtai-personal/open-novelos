import { AiCreditsPanel } from "@/modules/ai-credits/presentation/components/AiCreditsPanel";
import { AiProviderSettings } from "@/modules/authoring/presentation/components/AiProviderSettings";
import { AiTaskRoutingSettings } from "@/modules/studio/presentation/components/AiTaskRoutingSettings";
import { Bot, Loader2, Save, Sparkles } from "lucide-react";
import { CRITICAL_DIMENSIONS } from "@/modules/studio/domain/studio.constants";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { Field, Panel, StatusPill, Toggle } from "@/modules/studio/presentation/components/StudioUi";
import { MobileCollapsible } from "@/modules/studio/presentation/components/MobileCollapsible";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";

export function AiConfigTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const {
    data,
    busy,
    settingsDraft,
    setSettingsDraft,
    settingsDirty,
    saveSettings,
    restoreSettings,
  } = studio;
  if (!data || !settingsDraft) return null;

  const cloudProjectId = data.cloudSync.remoteProjectId;

  return (
    <div className="grid gap-3 pb-24 sm:gap-4">
      <EditorialPageHeader
        eyebrow={t("Dự án · AI", "Project · AI")}
        title={t("Cấu hình AI", "AI configuration")}
        description={t("Điểm AI, khóa AI và cách AI chạy cho truyện này. Kỹ năng viết nằm ở mục Kỹ năng AI.", "AI credits, AI keys, and how AI runs for this story. Writing skills live under AI skills.")}
        compact
      />

      <div className="sticky top-[4.25rem] z-20 flex flex-wrap items-center justify-between gap-3 border-y border-border/80 bg-background/95 p-3 transition-[top,background-color,border-color] duration-200 sm:px-4">
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-200">{settingsDirty ? t("Có thay đổi môi trường AI chưa lưu", "Unsaved AI runtime changes") : t("Môi trường AI đã đồng bộ", "AI runtime is synchronized")}</div>
          <div className="truncate text-[11px] text-slate-600">{t("Cài đặt riêng của truyện này", "Settings for this story only")}</div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={restoreSettings} disabled={!settingsDirty || busy !== null} className="h-9 rounded-md border border-slate-700 px-3 text-sm transition-[background-color,border-color,color,opacity] duration-200 hover:bg-slate-800 disabled:opacity-40">{t("Khôi phục", "Restore")}</button>
          <button type="button" onClick={() => void saveSettings()} disabled={!settingsDirty || busy !== null} className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-indigo-500 px-4 text-sm font-semibold text-white transition-[background-color,opacity] duration-200 hover:bg-indigo-400 disabled:opacity-40">
            {busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t("Lưu môi trường AI", "Save AI runtime")}
          </button>
        </div>
      </div>

      <AiProviderSettings projectId={data.project.id} cloudProjectId={cloudProjectId} onSaved={() => void studio.reload()} />

      {cloudProjectId ? (
        <>
          <AiCreditsPanel projectId={cloudProjectId} />
        </>
      ) : (
        <Panel title={t("AI đám mây", "Cloud AI")} subtitle={t("Kết nối truyện với đám mây để dùng khóa AI của riêng bạn hoặc điểm AI.", "Connect this story to Cloud to use your own AI key or AI credits.")} icon={<Sparkles className="h-4 w-4" />}>
          <AppLink href={`/projects/${encodeURIComponent(data.project.id)}/source-sync`} className="inline-flex h-10 items-center rounded-md border border-indigo-300/25 bg-indigo-300/10 px-4 text-sm font-medium text-indigo-100 transition-colors hover:bg-indigo-300/15">{t("Mở Nguồn và đồng bộ", "Open Source & Sync")}</AppLink>
        </Panel>
      )}

      <AiTaskRoutingSettings projectId={data.project.id} remoteProjectId={cloudProjectId} onSaved={(next) => {
        setSettingsDraft((current) => current ? {
          ...current,
          ollama: {
            ...current.ollama,
            baseUrl: next.baseUrl,
            model: next.routes.chapterSeed.model,
            numCtx: next.routes.chapterSeed.numCtx,
            temperature: next.routes.chapterSeed.temperature,
          },
        } : current);
        void studio.reload();
      }} />

      <div className="grid gap-3 xl:grid-cols-2">
        <MobileCollapsible title={t("Ollama · thiết lập chạy nâng cao", "Ollama · advanced runtime")} icon={<Bot className="h-4 w-4" />} collapsibleDesktop>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <StatusPill ok={data.ollama.available}>{data.ollama.available ? `${t("Trực tuyến", "Online")} · ${data.ollama.latencyMs ?? "?"} ms` : t("Không kết nối", "Offline")}</StatusPill>
            <StatusPill ok={data.ollama.modelInstalled}>{data.ollama.modelInstalled ? t("Mô hình sẵn sàng", "Model ready") : t("Chưa có mô hình", "Model unavailable")}</StatusPill>
          </div>
          <p className="mb-3 text-xs leading-5 text-slate-500">{t("Mô hình, ngữ cảnh và độ ngẫu nhiên được cấu hình riêng cho từng hành động trong phần định tuyến AI. Phần này chỉ giữ thời gian chờ và số lượt sửa chung.", "Model, context, and temperature are configured per action in AI routing. This section only keeps the shared timeout and revision limits.")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("Thời gian chờ (ms)", "Timeout (ms)")}><input type="number" min={10000} max={3600000} step={10000} value={settingsDraft.ollama.timeoutMs} onChange={(event) => setSettingsDraft({ ...settingsDraft, ollama: { ...settingsDraft.ollama, timeoutMs: Number(event.target.value) } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" /></Field>
            <Field label={t("Lượt sửa tối đa", "Maximum revision passes")}><input type="number" min={0} max={5} value={settingsDraft.ollama.maxRevisionPasses} onChange={(event) => setSettingsDraft({ ...settingsDraft, ollama: { ...settingsDraft.ollama, maxRevisionPasses: Number(event.target.value) } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" /></Field>
          </div>
          <div className="mt-3"><Toggle checked={settingsDraft.ollama.autoCritique} onChange={(checked) => setSettingsDraft({ ...settingsDraft, ollama: { ...settingsDraft.ollama, autoCritique: checked } })} title={t("Tự kiểm tra sau khi viết", "Auto-review after writing")} text={t("Chạy bước đánh giá trước khi trả bản thô.", "Run an evaluation pass before returning Raw output.")} compact /></div>
        </MobileCollapsible>

        <MobileCollapsible title={t("Quy trình viết", "Writing workflow")} icon={<Sparkles className="h-4 w-4" />} collapsibleDesktop>
          <div className="grid gap-2">
            <Toggle checked={settingsDraft.writing.requireScenePlan} onChange={(checked) => setSettingsDraft({ ...settingsDraft, writing: { ...settingsDraft.writing, requireScenePlan: checked } })} title={t("Nhắc lập kế hoạch cảnh", "Recommend a scene plan")} text={t("Hiện cảnh báo khi thiếu kế hoạch cảnh; vẫn cho phép viết tự do.", "Show a warning when no scene plan exists; free-form writing remains available.")} compact />
            <Toggle checked={settingsDraft.writing.requireWritingEval} onChange={(checked) => setSettingsDraft({ ...settingsDraft, writing: { ...settingsDraft.writing, requireWritingEval: checked } })} title={t("Nhắc đánh giá sau khi viết", "Recommend a writing evaluation")} text={t("Hiện cảnh báo khi thiếu đánh giá; tác giả vẫn tự quyết định có tiếp tục.", "Show a warning when no evaluation exists; the author still decides whether to continue.")} compact />
          </div>
          <details className="mt-3 border-y border-slate-800 bg-slate-950/25 p-3">
            <summary className="cursor-pointer text-xs font-medium text-slate-400">{t("Tiêu chí bắt buộc", "Required criteria")} · {settingsDraft.writing.criticalDimensions.length}/{CRITICAL_DIMENSIONS.length}</summary>
            <div className="mt-3 grid gap-2">
              {CRITICAL_DIMENSIONS.map(({ key, label, labelEn, description, descriptionEn }) => (
                <Toggle key={key} checked={settingsDraft.writing.criticalDimensions.includes(key)} onChange={(checked) => setSettingsDraft({ ...settingsDraft, writing: { ...settingsDraft.writing, criticalDimensions: checked ? [...new Set([...settingsDraft.writing.criticalDimensions, key])] : settingsDraft.writing.criticalDimensions.filter((item) => item !== key) } })} title={t(label, labelEn)} text={t(description, descriptionEn)} compact />
              ))}
            </div>
          </details>
        </MobileCollapsible>
      </div>
    </div>
  );
}
