import { BookOpenText, CheckCircle2, FileText, ListTree, Orbit, ShieldCheck, Sparkles, TriangleAlert, Users, X } from "lucide-react";
import type { ReactNode } from "react";
import type { AiContextAuditSnapshot } from "@/modules/authoring/domain/authoring.types";
import { ContextProvenancePreview } from "@/modules/authoring/presentation/components/ContextProvenancePreview";
import { LinkedWritingContextPanel } from "@/modules/authoring/presentation/components/LinkedWritingContextPanel";
import { ExactAiContextAudit } from "@/modules/authoring/presentation/components/ExactAiContextAudit";
import type { EditorContextMode } from "@/modules/authoring/presentation/hooks/useAuthorEditorLayout";
import type { JsonObject, ProjectDashboard } from "@/modules/studio/domain/studio.types";
import { textOf } from "@/modules/studio/presentation/utils/studio-formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type TimelinePoint = JsonObject & {
  chapter?: number;
  title?: string;
  summary?: string;
  sourceStatus?: string;
  isCurrent?: boolean;
  projections?: JsonObject[];
  projectionStatus?: string;
};

function asText(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function activeTimelinePoint(data: ProjectDashboard) {
  const points = data.inspector.chapterTimeline.chapters as TimelinePoint[];
  return points.find((point) => point.isCurrent === true)
    ?? points.find((point) => point.chapter === data.inspector.chapterTimeline.latestChapter)
    ?? null;
}

export function EditorContextPanel({
  data,
  chapter,
  mode,
  exactContextAudit,
  onModeChange,
  onClose,
}: {
  data: ProjectDashboard;
  chapter: number;
  mode: EditorContextMode;
  exactContextAudit: AiContextAuditSnapshot | null;
  onModeChange: (mode: EditorContextMode) => void;
  onClose: () => void;
}) {
  const { t } = useUiLanguage();
  const plan = data.story.plan;

  return (
    <aside data-mode={mode} className={`editor-context-panel min-w-0 overflow-hidden border-l border-border border-t-2 ${mode === "outline" ? "border-t-indigo-300 bg-card" : "border-t-jade bg-panel"}`} aria-label={t("Ngữ cảnh trình soạn thảo", "Editor context")}>
      <header className="flex min-h-14 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          {mode === "context" ? <Sparkles className="h-4 w-4 shrink-0 text-jade" /> : mode === "canon" ? <BookOpenText className="h-4 w-4 shrink-0 text-jade" /> : <ListTree className="h-4 w-4 shrink-0 text-jade" />}
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground">{mode === "context" ? t("Trình kiểm tra ngữ cảnh viết", "Writing Context Inspector") : mode === "canon" ? t("Tàng Thư Các", "Library Pavilion") : t("Dàn ý chương", "Chapter outline")}</div>
            <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[.14em] text-muted-foreground">{t(`Bản thảo · Chương ${chapter} · Chỉ đọc`, `Draft · Chapter ${chapter} · Read only`)}</div>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label={t("Đóng ngữ cảnh", "Close context")} className="grid h-8 w-8 place-items-center border border-border text-muted-foreground hover:border-jade/50 hover:text-jade">
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="grid grid-cols-3 border-b border-border" role="tablist" aria-label={t("Loại ngữ cảnh", "Context type")}>
        <ContextTab active={mode === "context"} onClick={() => onModeChange("context")} icon={<Sparkles className="h-3.5 w-3.5" />} label={t("Ngữ cảnh AI", "AI Context")} />
        <ContextTab active={mode === "canon"} onClick={() => onModeChange("canon")} icon={<BookOpenText className="h-3.5 w-3.5" />} label={t("Ngọc Giản", "Canon")} />
        <ContextTab active={mode === "outline"} onClick={() => onModeChange("outline")} icon={<ListTree className="h-3.5 w-3.5" />} label={t("Dàn ý", "Outline")} />
      </div>

      <div className="grid gap-4 p-4 text-sm">
        {mode === "context" ? (
          <WritingContextPreview data={data} chapter={chapter} exactContextAudit={exactContextAudit} />
        ) : mode === "canon" ? (
          <>
            <LinkedWritingContextPanel graph={data.storyGraph} chapterNumber={chapter} outlineNodeIds={data.story.nextChapter === chapter ? plan.outlineNodeIds : []} canonNodeIds={data.story.nextChapter === chapter ? plan.canonNodeIds : []} />
            <ContextSection label={t("Tính toàn vẹn của ngữ cảnh", "Context integrity")}>
              <div className="flex items-start gap-2 bg-background p-3 text-xs leading-5 text-muted-foreground"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-jade" /><span>{t("Ngữ cảnh chỉ đọc từ nguồn hiện hành; đề xuất AI không tự thay đổi Canon.", "Context is read from the current source; AI proposals never change Canon automatically.")}</span></div>
            </ContextSection>
          </>
        ) : (
          <>
            <section className="border-t-2 border-indigo-300 bg-card p-4">
              <div className="font-mono text-[10px] uppercase tracking-[.14em] text-indigo-300">{t(`Chương ${chapter} · Bản đồ tự sự`, `Chapter ${chapter} · Narrative map`)}</div>
              <h3 className="mt-3 text-lg font-semibold text-foreground">{plan.title || t("Chương chưa đặt tên", "Untitled chapter")}</h3>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{plan.purpose || t("Chưa có mục đích chương trong nguồn hiện hành.", "No chapter purpose exists in the current source.")}</p>
              <div className="mt-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.1em] text-muted-foreground"><span className="text-primary">POV</span><span>{plan.pov || t("Chưa khóa", "Not locked")}</span></div>
            </section>
            <ContextSection label={t("Cảnh / Nhịp", "Scene / Beat")}>
              {plan.beats.length ? <ol className="grid gap-0">{plan.beats.slice(0, 6).map((beat, index) => <li key={`${beat}-${index}`} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3 border-b border-border py-3 last:border-b-0"><span className={`grid h-7 w-7 place-items-center font-mono text-[11px] ${index === 0 ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>{String(index + 1).padStart(2, "0")}</span><span className="text-xs leading-5 text-muted-foreground">{beat}</span></li>)}</ol> : <ContextEmpty text={t("Chưa có nhịp cho chương này.", "No beats are available for this chapter yet.")} />}
            </ContextSection>
            <LinkedWritingContextPanel graph={data.storyGraph} chapterNumber={chapter} outlineNodeIds={data.story.nextChapter === chapter ? plan.outlineNodeIds : []} canonNodeIds={data.story.nextChapter === chapter ? plan.canonNodeIds : []} defaultFilter="outline" />
          </>
        )}
      </div>
    </aside>
  );
}

function WritingContextPreview({ data, chapter, exactContextAudit }: { data: ProjectDashboard; chapter: number; exactContextAudit: AiContextAuditSnapshot | null }) {
  const { t } = useUiLanguage();
  const timeline = data.inspector.chapterTimeline;
  const activePoint = activeTimelinePoint(data);
  const activeChapter = typeof activePoint?.chapter === "number" ? activePoint.chapter : timeline.latestChapter;
  const projections = activePoint?.projectionStatus === "current" && Array.isArray(activePoint.projections) ? activePoint.projections : [];
  const plan = data.story.plan;
  const continuityItems = [...plan.continuityChecks, ...plan.constraints].filter(Boolean).slice(0, 4);
  const anchorRelationship = activeChapter > 0
    ? chapter > activeChapter
      ? t(`Chương ${chapter} bắt đầu sau Nút hiện hành ở Chương ${activeChapter}.`, `Chapter ${chapter} starts after Active Node Chapter ${activeChapter}.`)
      : chapter === activeChapter
        ? t(`Bạn đang viết ngay tại Nút hiện hành ở Chương ${activeChapter}.`, `You are writing at Active Node Chapter ${activeChapter}.`)
        : t(`Bạn đang chỉnh sửa trước Nút hiện hành ở Chương ${activeChapter}; thay đổi có thể khiến ngữ cảnh phía sau cần đồng bộ lại.`, `You are editing before Active Node Chapter ${activeChapter}; downstream context may need to be refreshed.`)
    : t("Chưa có Nút hiện hành để làm mốc liền mạch.", "No Active Node exists yet to serve as the continuity anchor.");

  return (
    <>
      <section className="border-t-2 border-jade bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[.13em] text-jade"><Sparkles className="h-3.5 w-3.5" />{t("Trình kiểm tra ngữ cảnh", "Context inspector")}</span>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] ${timeline.stale ? "border-amber-400/30 text-amber-200" : "border-jade/30 text-jade"}`}>{timeline.stale ? t("Dòng thời gian cần đồng bộ", "Timeline needs sync") : t("Nguồn hiện hành", "Current source")}</span>
        </div>
        <h3 className="mt-3 text-lg font-semibold text-foreground">{t(`Ngữ cảnh cho Chương ${chapter}`, `Context for Chapter ${chapter}`)}</h3>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{anchorRelationship}</p>
        <p className="mt-3 border-l-2 border-amber-ink/60 pl-3 text-[11px] leading-5 text-muted-foreground">{t("Bản đối chiếu chính xác phía dưới phản ánh yêu cầu AI gần nhất của chương này trong phiên làm việc. Các phần xem trước còn lại phản ánh trạng thái hiện tại của dự án và có thể đã thay đổi sau yêu cầu đó.", "The exact audit below reflects the latest AI request for this chapter in the current session. The remaining preview sections reflect current project state and may have changed since that request.")}</p>
      </section>

      <ExactAiContextAudit snapshot={exactContextAudit} chapter={chapter} />

      <ContextSection label={t("Mốc thời gian hiện tại", "Current temporal anchor")}>
        {activePoint ? (
          <div className="bg-background p-3">
            <div className="flex items-center justify-between gap-3"><span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground"><Orbit className="h-4 w-4 text-jade" />{t(`Chương ${activeChapter}`, `Chapter ${activeChapter}`)}</span><span className="font-mono text-[10px] uppercase tracking-[.1em] text-jade">{t("HIỆN HÀNH", "ACTIVE")}</span></div>
            {activePoint.title ? <div className="mt-1 text-xs text-muted-foreground">{asText(activePoint.title)}</div> : null}
            {activePoint.summary ? <p className="mt-2 line-clamp-3 text-[11px] leading-5 text-muted-foreground">{asText(activePoint.summary)}</p> : null}
          </div>
        ) : <ContextEmpty text={t("Chưa có mốc đã viết trên dòng thời gian để neo ngữ cảnh.", "No written timeline point exists to anchor context yet.")} />}
      </ContextSection>

      <ContextProvenancePreview data={data} chapter={chapter} />

      <ContextSection label={t("Bản chiếu nhân vật tại Nút hiện hành", "Character projections at Active Node")}>
        {projections.length ? projections.slice(0, 6).map((row, index) => (
          <div key={textOf(row, "id") || `${textOf(row, "name")}-${index}`} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3 border-b border-border py-3 last:border-b-0">
            <span className="grid h-7 w-7 place-items-center bg-jade/10 text-jade"><Users className="h-3.5 w-3.5" /></span>
            <div className="min-w-0"><div className="truncate text-xs font-medium text-foreground">{textOf(row, "name") || t("Nhân vật chưa định danh", "Unnamed character")}</div><div className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-muted-foreground">{row.stateAfterChapter && typeof row.stateAfterChapter === "object" ? textOf(row.stateAfterChapter as JsonObject, "stateSummary", "currentActivity", "cultivation", "location", "condition") : t("Đã có bản chiếu nhưng chưa có tóm tắt trạng thái.", "Projection exists without a state summary.")}</div></div>
          </div>
        )) : <ContextEmpty text={activePoint?.projectionStatus === "missing" || activePoint?.projectionStatus === "stale" ? t("World State của chương hiện hành chưa xác định hoặc cần dựng lại; hãy đồng bộ sau khi viết xong chương.", "The Active chapter World State is missing or stale; sync it after finishing the chapter.") : t("Nút hiện hành chưa có bản chiếu nhân vật.", "The Active Node has no character projections yet.")} />}
      </ContextSection>

      <ContextSection label={t("Ngữ cảnh lập kế hoạch hiện có", "Visible planning context")}>
        <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border">
          <ContextDatum label={t("Nhịp", "Beats")} value={String(plan.beats.length)} />
          <ContextDatum label={t("Nút Canon", "Canon nodes")} value={String(data.storyGraph.counts.canonLikeNodes)} />
          <ContextDatum label={t("Tệp nguồn", "Source files")} value={String(data.source.fileCount)} />
          <ContextDatum label={t("Bản chiếu", "Projections")} value={String(projections.length)} />
        </div>
        {plan.purpose ? <p className="mt-2 text-xs leading-5 text-muted-foreground"><span className="font-medium text-foreground">{t("Mục đích chương:", "Chapter purpose:")}</span> {plan.purpose}</p> : null}
      </ContextSection>

      <ContextSection label={t("Ràng buộc liền mạch hiện có", "Visible continuity constraints")}>
        {continuityItems.length ? <ul className="grid gap-2">{continuityItems.map((item, index) => <li key={`${item}-${index}`} className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-jade" />{item}</li>)}</ul> : <ContextEmpty text={t("Trạng thái dự án hiện tại chưa cung cấp phép kiểm tra hoặc ràng buộc liền mạch nào.", "No continuity checks or constraints are exposed in the current project state.")} />}
      </ContextSection>

      {timeline.stale ? (
        <div className="flex items-start gap-2 border border-amber-400/20 bg-amber-400/[.05] p-3 text-xs leading-5 text-amber-100/80"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>{t("Dòng thời gian đã cũ. Bản xem trước trạng thái hiện tại có thể chưa phản ánh nguồn mới nhất; bản đối chiếu chính xác ở trên vẫn ghi nhận đúng yêu cầu đã chạy.", "The timeline is stale. Current-state preview may not reflect the latest source; the exact audit above remains the record of the request that actually ran.")}</span></div>
      ) : null}
    </>
  );
}

function ContextTab({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return <button type="button" role="tab" aria-selected={active} onClick={onClick} className={`inline-flex min-h-11 items-center justify-center gap-1.5 border-b-2 px-2 font-mono text-[10px] uppercase tracking-[.06em] sm:px-3 sm:text-[11px] ${active ? "border-jade bg-jade/[.06] text-jade" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{icon}{label}</button>;
}

function ContextSection({ label, children }: { label: string; children: ReactNode }) {
  return <section className="grid gap-2 border-b border-border/70 pb-4 last:border-b-0 last:pb-0"><h3 className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">{label}</h3>{children}</section>;
}

function ContextEmpty({ text }: { text: string }) {
  return <p className="border-l-2 border-amber-ink/60 px-3 py-1 text-xs leading-5 text-muted-foreground">{text}</p>;
}

function ContextDatum({ label, value }: { label: string; value: string }) {
  return <div className="bg-background p-3"><div className="font-mono text-[10px] uppercase tracking-[.12em] text-muted-foreground">{label}</div><div className="mt-1 text-sm font-semibold text-foreground">{value}</div></div>;
}
