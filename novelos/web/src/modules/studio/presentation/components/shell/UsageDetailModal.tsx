import { X } from "lucide-react";
import type { AiChapterJob, AiRequestUsage } from "@/modules/studio/domain/ai-jobs.types";
import { AiUsageBar, formatUsageDuration, formatUsageNumber } from "@/modules/studio/presentation/components/shell/AiUsageBar";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Presence = { mounted: boolean; visible: boolean };
type UsageDetail = { job: AiChapterJob; usage: AiRequestUsage };

export function UsageDetailModal({
  presence,
  detail,
  onClose,
}: {
  presence: Presence;
  detail: UsageDetail | null;
  onClose: () => void;
}) {
  const { language, t } = useUiLanguage();
  if (!presence.mounted || !detail) return null;
  const { usage } = detail;
  return (
    <div className="!fixed inset-0 z-[60] grid place-items-center p-4" aria-hidden={!presence.visible}>
      <button type="button" aria-label={t("Đóng chi tiết ngữ cảnh", "Close context details")} onClick={onClose} data-visible={presence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/75" />
      <div data-visible={presence.visible} className="novelos-modal-surface xianxia-panel relative z-10 w-full max-w-lg p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-[.2em] text-jade/50">{t("Chi tiết ngữ cảnh", "Context detail")}</div>
            <h3 className="mt-1 text-lg font-semibold text-foreground">{usage.stage}</h3>
          </div>
          <button type="button" aria-label={t("Đóng chi tiết ngữ cảnh", "Close context details")} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-md border border-border text-muted-foreground hover:bg-secondary hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5"><AiUsageBar usage={usage} /></div>
        <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
          <Metric label="Input" value={`${formatUsageNumber(usage.inputTokens, language)} ${t("token", "tokens")}`} />
          <Metric label="Output" value={`${formatUsageNumber(usage.outputTokens, language)} ${t("token", "tokens")}`} />
          <Metric label={t("Tổng thời gian", "Total time")} value={formatUsageDuration(usage.totalDurationMs)} />
          <Metric label={t("Nạp mô hình", "Model load")} value={formatUsageDuration(usage.loadDurationMs)} />
        </dl>
        {usage.languageRepaired && (
          <div className="mt-3 rounded-lg border border-amber-ink/20 bg-amber-ink/5 p-3 text-xs text-amber-ink">
            {t("AI đã bị phát hiện trả sai ngôn ngữ và NovelOS đã tự sửa về tiếng Việt trước khi nhận kết quả.", "AI returned the wrong language and NovelOS repaired it before accepting the result.")}
          </div>
        )}
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-card/50 p-3">
      <dt className="text-muted-foreground/70">{label}</dt>
      <dd className="mt-1 text-foreground/90">{value}</dd>
    </div>
  );
}
