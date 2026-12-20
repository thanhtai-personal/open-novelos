import { ArrowRight, CheckCircle2, History, Orbit, RefreshCw, X } from "lucide-react";
import type { ChapterSettlementFeedback } from "@/modules/authoring/presentation/hooks/useChapterVersionActions";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function SettlementWorldStateNotice({
  feedback,
  activeTimelineChapter,
  timelineStale,
  onOpenTimeline,
  onDismiss,
}: {
  feedback: ChapterSettlementFeedback;
  activeTimelineChapter: number;
  timelineStale: boolean;
  onOpenTimeline: () => void | Promise<void>;
  onDismiss: () => void;
}) {
  const { t } = useUiLanguage();
  const settledChapter = feedback.chapter;
  const pendingAdvance = settledChapter > activeTimelineChapter;
  const historicalSettlement = activeTimelineChapter > 0 && settledChapter < activeTimelineChapter;

  const title = pendingAdvance
    ? t(`Chương ${settledChapter} đã chốt · Dòng thời gian hiện hành vẫn ở Chương ${activeTimelineChapter || "—"}`, `Chapter ${settledChapter} settled · Active Timeline is still at Chapter ${activeTimelineChapter || "—"}`)
    : historicalSettlement
      ? t(`Chương ${settledChapter} đã chốt lại · Nút hiện hành vẫn là Chương ${activeTimelineChapter}`, `Chapter ${settledChapter} was re-settled · Active Node remains Chapter ${activeTimelineChapter}`)
      : t(`Chương ${settledChapter} đã chốt · Trạng thái thế giới đang khớp Nút hiện hành`, `Chapter ${settledChapter} settled · World state matches the Active Node`);

  const description = pendingAdvance
    ? t(
        "Bản Sẵn sàng đã được kích hoạt để phát hành, nhưng NovelOS không tự đồng bộ dòng thời gian nhằm tránh phát sinh lượt dùng AI ngoài ý muốn. Hãy mở Dòng thời gian và đồng bộ khi bạn muốn bản chiếu xác nhận mốc hiện tại mới.",
        "The Ready version is active for publication, but NovelOS does not run Timeline Sync automatically to avoid unexpected AI/token usage. Open Timeline and sync when you want projections to confirm the new present point.",
      )
    : historicalSettlement
      ? t(
          "Bạn vừa thay bản chuẩn của một chương trước đó. Nút hiện hành không lùi lại, nhưng các bản chiếu phía sau có thể cần làm mới tùy nguồn gốc và ranh giới ảnh chụp đã chốt.",
          "You changed the authority of a historical chapter. The Active Node does not move backward, but downstream projections may need refresh depending on provenance and settled snapshot boundaries.",
        )
      : t(
          "Bản chuẩn để phát hành và Dòng thời gian hiện hành đang cùng neo ở chương này. Nếu nguồn hoặc bản chiếu không còn mới, Dòng thời gian vẫn sẽ báo cần đồng bộ.",
          "Publication authority and the Active Timeline currently anchor to this chapter. If source/projections are no longer fresh, Timeline will still report its own sync-required state.",
        );

  return (
    <section className={`my-3 border px-4 py-4 ${pendingAdvance || historicalSettlement || timelineStale ? "border-amber-400/25 bg-amber-400/[.045]" : "border-emerald-400/25 bg-emerald-950/[.08]"}`} aria-label={t("Kết quả chốt chương", "Chapter settlement result")}>
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border ${pendingAdvance || historicalSettlement || timelineStale ? "border-amber-400/25 bg-amber-400/[.07] text-amber-200" : "border-emerald-400/25 bg-emerald-300/[.07] text-emerald-200"}`}>
          {pendingAdvance ? <RefreshCw className="h-4 w-4" /> : historicalSettlement ? <History className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className={`font-mono text-[11px] font-semibold uppercase tracking-[.12em] ${pendingAdvance || historicalSettlement || timelineStale ? "text-amber-200" : "text-emerald-300"}`}>
                {t("Vòng lặp truyện sống · Chốt bản", "Living Story Loop · Settlement")}
              </div>
              <h3 className="mt-1 text-sm font-semibold text-foreground">{title}</h3>
            </div>
            <button type="button" onClick={onDismiss} aria-label={t("Đóng thông báo chốt chương", "Dismiss settlement notice")} className="grid h-7 w-7 shrink-0 place-items-center text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
          </div>

          <p className="mt-2 max-w-4xl text-xs leading-5 text-muted-foreground">{description}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[.08em]">
            <span className="inline-flex items-center gap-1.5 border border-border bg-background/60 px-2.5 py-1.5 text-muted-foreground"><CheckCircle2 className="h-3 w-3 text-emerald-300" />{t(`Bản Sẵn sàng đang dùng · Ch.${settledChapter}`, `Ready Active · Ch.${settledChapter}`)}</span>
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60" />
            <span className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 ${pendingAdvance || historicalSettlement || timelineStale ? "border-amber-400/20 bg-amber-400/[.04] text-amber-100/80" : "border-emerald-400/20 bg-emerald-400/[.04] text-emerald-100/80"}`}><Orbit className="h-3 w-3" />{activeTimelineChapter > 0 ? t(`Dòng thời gian hiện hành · Ch.${activeTimelineChapter}`, `Active Timeline · Ch.${activeTimelineChapter}`) : t("Dòng thời gian hiện hành · chưa có nút", "Active Timeline · no node yet")}</span>
          </div>

          <button type="button" onClick={() => void onOpenTimeline()} className="xianxia-toolbar-control mt-3 inline-flex min-h-9 items-center gap-2 px-3 text-xs font-medium">
            {pendingAdvance || historicalSettlement || timelineStale ? t("Mở Dòng thời gian để kiểm tra / đồng bộ", "Open Timeline to inspect / sync") : t("Mở Dòng thời gian", "Open Timeline")}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
