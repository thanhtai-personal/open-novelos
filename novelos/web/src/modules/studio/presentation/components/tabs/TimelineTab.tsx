import { Activity, Loader2, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useTimelineSync } from "@/modules/studio/presentation/hooks/useTimelineSync";
import type { StudioRow } from "@/modules/studio/domain/studio.view-types";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { sourceOf, textOf } from "@/modules/studio/presentation/utils/studio-formatters";
import { EmptyState, FilePreviewBlock, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { OutlineChapterTimeline } from "@/modules/studio/presentation/components/tabs/OutlineChapterTimeline";
import { TimelineStaleImpactNotice } from "@/modules/studio/presentation/components/TimelineStaleImpactNotice";
import { useAnalyticsTrack } from "@/modules/analytics/presentation/hooks/useAnalyticsEvents";
import { GptFallbackPrompt } from "@/modules/studio/presentation/components/GptFallbackPrompt";

function TimelineCard({ row, onOpen }: { row: StudioRow; onOpen: (path: string) => void }) {
  const { t } = useUiLanguage();
  const source = sourceOf(row);
  return (
    <div className="border-b border-slate-800 px-3 py-3 transition-colors hover:bg-slate-900/30">
      <div className="text-sm leading-6 text-slate-200">{textOf(row, "label") || t("Sự kiện chưa có nhãn", "Unlabeled event")}</div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
        <span>{t("Thứ tự", "Order")}: {textOf(row, "order") || "—"}</span>
        {source.line && <span>{t("Dòng", "Line")} {source.line}</span>}
      </div>
      {source.path && <button onClick={() => onOpen(source.path)} className="mt-2 block max-w-full truncate text-left text-xs font-medium text-emerald-300 transition-colors duration-200 hover:text-emerald-200">{t("Mở nguồn sự kiện", "Open event source")}</button>}
    </div>
  );
}

export function TimelineTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const { data, timeline, timelineQuery, setTimelineQuery, preview, openFile, reload } = studio;
  const sync = useTimelineSync(data?.project.id ?? "", reload, {
    aiReady: studio.aiReady,
    remoteProjectId: data?.cloudSync.remoteProjectId,
  });
  const trackAnalytics = useAnalyticsTrack();
  const [sourceOpen, setSourceOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(50);
  useEffect(() => {
    if (!data?.project.id) return;
    trackAnalytics("timeline_opened", {
      projectId: data.project.id,
      properties: {},
    });
  }, [data?.project.id, trackAnalytics]);
  if (!data) return null;
  return (
    <div className="grid gap-4">
      <div><EditorialPageHeader compact eyebrow={t("Trục thời gian của truyện", "Story timeline")} title={t("Dòng thời gian", "Timeline")} description={t("Đối chiếu biến cố theo thứ tự và mở lại nguồn đã sinh ra từng mốc.", "Inspect events in sequence and reopen the source behind every timeline entry.")} /></div>
      <TimelineStaleImpactNotice data={data} />
      <OutlineChapterTimeline data={data} onOpenSource={(sourcePath) => { setSourceOpen(true); void openFile({ path: sourcePath }, "source"); }} onCorrectionSaved={reload} />
      <Panel title={`${t("Mốc sự kiện", "Timeline events")} (${timeline.length}/${data.inspector.timeline.length})`} icon={<Activity className="h-4 w-4" />}>
        <div className="mb-3 flex items-center justify-end gap-3"><button type="button" onClick={() => void sync.syncNow()} disabled={sync.syncing} className="inline-flex items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 transition-[background-color,border-color,color,opacity] duration-200 hover:bg-slate-800/60 disabled:opacity-40">{sync.syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} {t("Đồng bộ dòng thời gian (tốn điểm AI)", "Sync timeline (uses AI credits)")}</button></div>
        <InlineNotice show={Boolean(sync.notice)} visibleClassName="mb-3">{sync.notice}</InlineNotice>
        {sync.fallbackPrompt ? <div className="mb-3"><GptFallbackPrompt prompt={sync.fallbackPrompt} onClose={() => sync.setFallbackPrompt("")} /></div> : null}
        <input value={timelineQuery} onChange={(event) => { setTimelineQuery(event.target.value); setVisibleCount(50); }} placeholder={t("Tìm theo sự kiện hoặc nguồn...", "Search events or sources...")} className="sticky top-0 z-20 mb-4 w-full rounded-md border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" />
        {timeline.length ? (
          <>
          <div className="max-h-[42dvh] overflow-auto border-t border-slate-800 sm:max-h-[54vh] xl:max-h-[68vh]">
            {timeline.slice(0, visibleCount).map((row, index) => <TimelineCard key={textOf(row, "id") || `event-${index}`} row={row} onOpen={(path) => { setSourceOpen(true); void openFile({ path }, "source"); }} />)}
          </div>
          {timeline.length > visibleCount ? <button type="button" onClick={() => setVisibleCount((count) => count + 50)} className="author-btn-secondary mt-3 w-full">{t("Hiện thêm mốc", "Show more events")}</button> : null}
          </>
        ) : (
          <EmptyState title={t("Chưa có mốc thời gian phù hợp", "No matching timeline events")} text={t("Bấm “Đồng bộ dòng thời gian” khi bạn muốn cập nhật theo chính văn mới nhất. NovelOS không tự chạy tác vụ này.", "Use “Sync timeline” when you want to refresh from the latest manuscript. NovelOS does not run this task automatically.")} />
        )}
      </Panel>
      <StudioSecondaryDrawer open={sourceOpen} wide title={t("Nguồn của sự kiện", "Event source")} onClose={() => setSourceOpen(false)}>
        {preview ? <FilePreviewBlock preview={preview} /> : <EmptyState title={t("Chọn một sự kiện", "Select an event")} text={t("Bấm “Mở nguồn sự kiện” để đối chiếu sự kiện với tệp Canon hoặc chương đã sinh ra nó.", "Use “Open event source” to compare the event with the canon/chapter file that produced it.")} />}
      </StudioSecondaryDrawer>
    </div>
  );
}
