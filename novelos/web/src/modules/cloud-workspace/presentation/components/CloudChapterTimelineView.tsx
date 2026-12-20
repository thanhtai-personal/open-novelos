import { useMemo, useState } from "react";
import { MapPin, Orbit, Users } from "lucide-react";
import { cloudChapterTimeline } from "@/modules/cloud-workspace/domain/cloud-chapter-timeline";
import { projectChapterTimelineGraph } from "@/modules/studio/domain/chapter-projection-graph";
import {
  normalizeProjectionEvidence,
  projectionConfidence,
  type TimelinePoint,
  type TimelineProjection,
} from "@/modules/studio/domain/projection-known-state";
import { StoryGraphCanvas } from "@/modules/studio/presentation/components/graph/organisms/StoryGraphCanvas";
import type { CloudWorkspaceView } from "@/modules/cloud-workspace/domain/cloud-workspace-view.mjs";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function CloudChapterTimelineView({ view, onOpenRecord }: {
  view: CloudWorkspaceView | null;
  onOpenRecord: (syncId: string) => void;
}) {
  const { t } = useUiLanguage();
  const [selectedChapter, setSelectedChapter] = useState<number | null>(null);
  const [showConnections, setShowConnections] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(40);
  const records = useMemo(() => view ? [...view.records, ...view.chapterRawRecords, ...view.chapterApprovedRecords] : [], [view]);
  const timeline = useMemo(() => cloudChapterTimeline(records), [records]);
  const selected = timeline.points.find((point) => point.chapter === selectedChapter)
    ?? timeline.points.find((point) => point.isCurrent)
    ?? timeline.points[0];
  const graph = useMemo(() => {
    if (!showConnections || !selected) return null;
    const relevantIds = new Set(selected.projections.map((projection) => projection.characterId));
    const relevantPaths = new Set(selected.projections.map((projection) => projection.characterSourcePath).filter(Boolean));
    const profiles = records.filter((record) => record.subtype === "CHARACTER_REFERENCE" && !record.deleted
      && (relevantIds.has(record.cloudId ?? record.syncId) || relevantPaths.has(record.sourceRef)))
      .map((record) => ({ id: record.cloudId ?? record.syncId, label: record.title, sourcePath: record.sourceRef }));
    const base: StoryGraphView = {
      schemaVersion: "1.0", generatedAt: null, status: "current", nodes: [], edges: [], issues: [],
      counts: { nodes: 0, edges: 0, sourceNodes: 0, outlineNodes: 0, chapterNodes: 0,
        foreshadowNodes: 0, canonLikeNodes: 0, criticalIssues: 0, warnings: 0 },
      coverage: { indexedSourceFiles: 0, sourceNodes: 0, ungraphedSourceFiles: [], pendingSemanticMigrations: [] },
      linkedLists: { outline: [], chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] } },
    };
    return projectChapterTimelineGraph(base,
      [selected] as Parameters<typeof projectChapterTimelineGraph>[1], profiles);
  }, [records, showConnections, selected]);
  const selectedProjectionIds = new Set((selected?.projections ?? []).map((projection) => `projection:${projection.id}`));
  const connectionEdges = graph?.edges.filter((edge) => selectedProjectionIds.has(edge.from)) ?? [];
  const connectionNodeIds = new Set([...selectedProjectionIds, ...connectionEdges.flatMap((edge) => [edge.from, edge.to])]);
  const connectionNodes = graph?.nodes.filter((node) => connectionNodeIds.has(node.id)) ?? [];
  const visiblePoints = timeline.points.slice(-visibleLimit);
  if (!timeline.points.length) return <div className="xianxia-panel p-6 text-sm text-muted-foreground">{t("Chưa có chương để lập dòng thời gian.", "No chapters are available for the timeline.")}</div>;

  const manuscript = records.find((record) => record.subtype === "CHAPTER" && (record.cloudId ?? record.syncId) === selected?.chapterId);
  return (
    <section className="xianxia-panel grid gap-4 p-4 sm:p-5" aria-label={t("Dòng thời gian chương", "Chapter timeline")}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="editorial-kicker text-jade">{t("Hiện tại thế giới", "Story present")}</div>
          <h2 className="mt-1 flex items-center gap-2 text-lg font-semibold text-foreground"><Orbit className="h-5 w-5 text-jade" />{timeline.latestChapter ? t(`Đang viết tới chương ${timeline.latestChapter}`, `Writing has reached chapter ${timeline.latestChapter}`) : t("Chưa có chương đã viết", "No written chapter yet")}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t("Trạng thái thế giới được xác định sau khi viết chương và dùng để chuẩn bị chương kế tiếp.", "World state is determined after writing a chapter and used to prepare the next one.")}</p>
        </div>
        <span className="border border-jade/25 bg-jade/[.06] px-2 py-1 text-[11px] text-jade">{t(`Đang hiện ${visiblePoints.length}/${timeline.points.length} chương`, `Showing ${visiblePoints.length} of ${timeline.points.length} chapters`)}</span>
      </header>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label={t("Chọn chương trên timeline", "Select a timeline chapter")}>
        {visiblePoints.map((point) => <button key={point.chapter} type="button" onClick={() => setSelectedChapter(point.chapter)} aria-current={point.isCurrent ? "step" : undefined} className={`w-44 shrink-0 rounded-md border px-3 py-2 text-left text-xs ${selected?.chapter === point.chapter ? "border-jade/50 bg-jade/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
          <span className="block font-mono">{t(`Chương ${point.chapter}`, `Chapter ${point.chapter}`)}</span>
          <span className="mt-1 block truncate text-[11px]">{point.title && point.title !== t(`Chương ${point.chapter}`, `Chapter ${point.chapter}`) ? point.title : t("Chưa đặt tiêu đề", "No title yet")}</span>
        <span className="mt-0.5 block text-[11px]">{point.isCurrent ? t("Chương hiện tại", "Current chapter") : point.sourceStatus === "planned" ? t("Chưa viết", "Planned") : point.sourceStatus === "raw" ? t("Bản thô", "Raw draft") : point.sourceStatus === "approved" ? t("Đã duyệt", "Approved") : t("Đã viết", "Written")}</span>
        </button>)}
      </nav>
      {timeline.points.length > visibleLimit ? <button type="button" onClick={() => setVisibleLimit((limit) => limit + 40)} className="justify-self-start rounded-md border border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground">{t(`Hiện thêm chương cũ (còn ${timeline.points.length - visibleLimit})`, `Show older chapters (${timeline.points.length - visibleLimit} left)`)}</button> : null}

      {selected ? <div className="border-t border-border pt-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">{selected.title}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{t("Trạng thái thế giới sau chương này", "World state after this chapter")}: {selected.sourceStatus === "planned" ? t("Chưa viết", "Planned") : selected.projectionStatus === "current" ? t("Có thể dùng cho chương kế", "Ready for next chapter") : selected.projectionStatus === "stale" ? t("Cần dựng lại", "Needs rebuild") : selected.projectionStatus === "failed" ? t("Cần rà soát nhân vật", "Character review needed") : t("Chưa xác định", "Not determined yet")}</p>
            {(selected.sourceVersionDiffers || selected.sourceHashDiffers) ? <p className="mt-1 text-[11px] text-muted-foreground">{t("Trạng thái này được xác nhận từ bản chính văn trước; chính văn đã thay đổi từ đó. Chỉ cập nhật khi bạn yêu cầu rõ.", "This state was confirmed from an earlier manuscript; the manuscript has changed since. Refresh only on your explicit request.")}</p> : null}
          </div>
          {manuscript ? <button type="button" onClick={() => onOpenRecord(manuscript.syncId)} className="text-xs text-jade hover:underline">{t("Mở chính văn", "Open manuscript")}</button> : null}
        </div>
        {selected.unresolvedCharacters.length ? <p className="mt-3 text-xs text-amber-200">{t("Chưa nối được hồ sơ", "Unresolved profiles")}: {selected.unresolvedCharacters.join(", ")}</p> : null}
        {selected.unresolvedCorrections.length ? <p className="mt-3 text-xs text-amber-200">{t("Bản sửa trạng thái cần đối chiếu lại với chương hiện hành", "State corrections need review against the current manuscript")}: {selected.unresolvedCorrections.join(", ")}</p> : null}
        {selectedProjectionIds.size > 0 ? <div className="mt-3">
          <button type="button" onClick={() => setShowConnections((value) => !value)} aria-expanded={showConnections} className="rounded-md border border-jade/30 px-3 py-2 text-xs text-jade hover:bg-jade/10">{showConnections ? t("Ẩn liên kết hình chiếu", "Hide projection connections") : t("Xem liên kết hình chiếu", "View projection connections")}</button>
          {showConnections ? <div className="mt-3"><StoryGraphCanvas nodes={connectionNodes} edges={connectionEdges} compact onSelect={(node) => { const profileId = node.kind === "character" && node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data.profileId : null; const profile = records.find((record) => record.subtype === "CHARACTER_REFERENCE" && !record.deleted && ((record.cloudId ?? record.syncId) === profileId || node.provenance.sourceFile === record.sourceRef)); if (profile) onOpenRecord(profile.syncId); else if (node.kind === "chapter" && manuscript) onOpenRecord(manuscript.syncId); }} /></div> : null}
        </div> : null}
        {selected.projections.length ? <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{selected.projections.map((projection) => {
          const profile = records.find((record) => record.subtype === "CHARACTER_REFERENCE" && !record.deleted && (
            (record.cloudId ?? record.syncId) === projection.characterId
            || projection.characterSourcePath && record.sourceRef === projection.characterSourcePath));
          const state = projection.stateAfterChapter ?? {};
          // CloudChapterProjection has no derivedFrom/changedFields in its
          // type yet (the Cloud checkpoint may still carry them at runtime);
          // read them through the shared TimelineProjection shape so the
          // confidence/changed-fields display degrades to "ai"/none instead
          // of failing the typecheck when the fields are absent.
          const typedProjection = projection as unknown as TimelineProjection;
          const evidence = normalizeProjectionEvidence(
            typedProjection.evidence,
            projection.sourceHash ?? selected.manuscriptSourceHash ?? selected.timelineSourceHash ?? "",
          );
          const confidence = projectionConfidence(
            typedProjection,
            selected as unknown as TimelinePoint,
          );
          const changedFields = Array.isArray(typedProjection.changedFields)
            ? typedProjection.changedFields.filter((value): value is string => typeof value === "string")
            : [];
          const sourceVersion = projection.chapterVersionId ?? projection.sourceHash;
          return <article key={projection.id} className="rounded-md border border-border bg-background/40 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground"><Users className="h-3.5 w-3.5 text-jade" />{projection.name || profile?.title || projection.characterId}</div>
            {projection.stale ? <p className="mt-1 text-[11px] text-amber-200">{t("Bản chiếu đã cũ", "Projection is stale")}</p> : null}
            {projection.relevance ? <p className="mt-1 text-[11px] text-muted-foreground">{projection.relevance === "appears" ? t("Xuất hiện trong chương", "Appears in chapter") : projection.relevance === "state_changed_off_page" ? t("Trạng thái đổi ngoài trang", "State changed off page") : t("Được nhắc đến có liên quan", "Plot relevant reference")}</p> : null}
            <p className="mt-1 text-[11px] text-muted-foreground">{confidence === "stale" ? t("Bản chiếu cũ — đừng dùng làm trạng thái hiện hành", "Stale projection — do not use as current state") : confidence === "author_confirmed" ? t("Tác giả đã xác nhận", "Author confirmed") : confidence === "settled_snapshot" ? t("Ảnh chụp tự sự đã chốt", "Settled narrative snapshot") : confidence === "provisional" ? t("Bản provisional — chính văn chưa chốt", "Provisional — manuscript not settled") : t("AI suy ra · cần đối chiếu với chính văn", "AI-derived · verify against the manuscript")}</p>
            {changedFields.length ? <div className="mt-2 flex flex-wrap gap-1">{changedFields.map((field) => <span key={field} className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{field}</span>)}</div> : null}
            {state.cultivation ? <p className="mt-2 text-xs text-muted-foreground">{t("Cấp độ", "Level")}: {String(state.cultivation)}</p> : null}
            {state.location ? <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{String(state.location)}</p> : null}
            {state.currentActivity ? <p className="mt-1 text-xs text-muted-foreground">{t("Đang làm", "Current activity")}: {String(state.currentActivity)}</p> : null}
            {state.condition ? <p className="mt-1 text-xs text-muted-foreground">{t("Tình trạng", "Condition")}: {String(state.condition)}</p> : null}
            {evidence.length ? <div className="mt-2"><div className="text-[11px] font-medium text-muted-foreground">{t("Bằng chứng", "Evidence")} ({evidence.length})</div><ol className="mt-1 grid gap-1.5">{evidence.map((item, index) => <li key={`${item.sourceRef ?? ""}-${index}`} className="border-l border-jade/30 pl-2 text-[11px] leading-5 text-muted-foreground">{item.excerptOrRange || item.sourceRef || t("Chưa có trích đoạn", "No excerpt")}{item.sourceRef && item.excerptOrRange ? <span className="block font-mono text-[10px]">{item.sourceRef}</span> : null}</li>)}</ol></div> : <p className="mt-2 text-[11px] text-amber-200/80">{t("Chưa có bằng chứng cho bản chiếu này.", "No evidence recorded for this projection.")}</p>}
            {sourceVersion ? <p className="mt-1 font-mono text-[10px] text-muted-foreground">{t("Phiên bản nguồn", "Source version")}: {sourceVersion.slice(0, 12)}</p> : null}
            {projection.reviewStatus === "author_confirmed" ? <p className="mt-1 text-[11px] text-jade">{t("Tác giả đã xác nhận", "Author confirmed")}</p> : null}
            {profile ? <button type="button" onClick={() => onOpenRecord(profile.syncId)} className="mt-2 text-[11px] text-jade hover:underline">{t("Mở hồ sơ gốc", "Open character profile")}</button> : null}
          </article>;
        })}</div> : <p className="mt-4 text-xs text-muted-foreground">{selected.sourceStatus === "planned" ? t("Chưa có chính văn.", "No manuscript yet.") : t("Chưa có hình chiếu nhân vật được xác định cho chương này.", "No character projections have been determined for this chapter.")}</p>}
      </div> : null}
    </section>
  );
}
