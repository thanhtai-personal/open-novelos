import { X } from "lucide-react";
import type { AiChapterJob, AiRequestUsage } from "@/modules/studio/domain/ai-jobs.types";
import { AiUsageBar } from "@/modules/studio/presentation/components/shell/AiUsageBar";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Presence = { mounted: boolean; visible: boolean };

export function AiActivityDrawer({
  presence,
  activeJobs,
  recentUsage,
  onClose,
  onSelectUsage,
}: {
  presence: Presence;
  activeJobs: AiChapterJob[];
  recentUsage: Array<{ job: AiChapterJob; usage: AiRequestUsage }>;
  onClose: () => void;
  onSelectUsage: (value: { job: AiChapterJob; usage: AiRequestUsage }) => void;
}) {
  const { t } = useUiLanguage();
  if (!presence.mounted) return null;
  return (
    <div className="!fixed inset-0 z-50" aria-hidden={!presence.visible}>
      <button type="button" aria-label={t("Đóng tác vụ AI", "Close AI jobs")} onClick={onClose} data-visible={presence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/55" />
      <aside data-visible={presence.visible} className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 flex h-dvh w-[min(92vw,25rem)] flex-col overflow-y-auto border-l border-jade/15 p-5">
        <div className="mb-4 flex justify-end">
          <button type="button" aria-label={t("Đóng tác vụ AI", "Close AI jobs")} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-md border border-sidebar-border text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-5">
          <div>
            <div className="text-[11px] uppercase tracking-[.22em] text-jade/50">{t("Hoạt động AI", "AI Activity")}</div>
            <h3 className="mt-1 text-lg font-semibold text-foreground">{t("Tác vụ AI", "AI jobs")}</h3>
          </div>
          {activeJobs.length > 0 && (
            <div className="grid gap-2">
              {activeJobs.map((job) => (
                <div key={job.id} className="xianxia-panel p-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-jade">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-jade" />
                    {job.message}
                  </div>
                  {job.latestUsage && <div className="mt-3"><AiUsageBar usage={job.latestUsage} /></div>}
                </div>
              ))}
            </div>
          )}
          <div>
            <div className="mb-2 text-xs font-medium text-foreground/80">{t("Ngữ cảnh gần đây", "Recent context")}</div>
            {recentUsage.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground/70">{t("Chưa có telemetry.", "No telemetry yet.")}</div>
            ) : (
              <div className="grid gap-2">
                {recentUsage.map(({ job, usage }) => (
                  <button
                    type="button"
                    key={`${job.id}-${usage.id}`}
                    onClick={() => onSelectUsage({ job, usage })}
                    className="rounded-lg border border-border bg-card/70 p-3 text-left hover:border-jade/25 hover:bg-jade/5"
                  >
                    <AiUsageBar usage={usage} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
