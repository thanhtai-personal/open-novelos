import { Clock3, MapPin, Orbit, Sparkles } from "lucide-react";
import { useState } from "react";
import { saveAuthorProjectionCorrection } from "@/modules/studio/infrastructure/studio.functions";
import type { JsonObject, ProjectDashboard } from "@/modules/studio/domain/studio.types";
import {
  normalizeProjectionEvidence,
  projectionConfidence,
  type TimelinePoint,
  type TimelineProjection,
} from "@/modules/studio/domain/projection-known-state";
import { StoryGraphCanvas } from "@/modules/studio/presentation/components/graph/organisms/StoryGraphCanvas";
import { Panel } from "@/modules/studio/presentation/components/StudioUi";
import { useOutlineChapterTimeline, type ChapterTimelinePoint } from "@/modules/studio/presentation/hooks/useOutlineChapterTimeline";
import { useUiLanguage } from "@/shared/i18n/ui-language";

function asText(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function shortVersion(value: string) {
  return value.length > 12 ? value.slice(0, 12) : value;
}

function sourceStatusLabel(status: string | undefined, t: (vi: string, en: string) => string) {
  if (status === "planned") return t("Chưa viết", "Planned");
  if (status === "raw") return t("Bản thô", "Raw draft");
  if (status === "draft") return t("Bản nháp", "Draft");
  if (status === "ready") return t("Bản sẵn sàng", "Ready");
  return status || t("Đã viết", "Written");
}

function relevanceLabel(relevance: string | undefined, t: (vi: string, en: string) => string) {
  if (relevance === "appears") return t("Xuất hiện trong chương", "Appears in chapter");
  if (relevance === "state_changed_off_page") return t("Trạng thái đổi ngoài trang", "State changed off page");
  if (relevance === "plot_relevant_reference") return t("Được nhắc đến, liên quan cốt truyện", "Plot relevant reference");
  return relevance || "";
}

const CORRECTION_FIELDS = ["cultivation", "location", "condition", "currentActivity", "goal", "stateSummary"] as const;
type CorrectionField = typeof CORRECTION_FIELDS[number];
type CorrectionDraft = { chapter: number; characterId: string; expectedRevision: number;
  initial: Record<CorrectionField, string>; values: Record<CorrectionField, string>; note: string };

function CharacterProjection({ projection, point, onOpenSource, onEdit }: {
  projection: NonNullable<ChapterTimelinePoint["projections"]>[number];
  point: ChapterTimelinePoint;
  onOpenSource?: (path: string) => void;
  onEdit?: () => void;
}) {
  const { t } = useUiLanguage();
  const state = projection.stateAfterChapter ?? {};
  const cultivation = asText(state.cultivation);
  const location = asText(state.location);
  const condition = asText(state.condition ?? state.physicalCondition);
  const currentActivity = asText(state.currentActivity);
  const stateSummary = asText(state.stateSummary);
  const extraEntries = Object.entries(state).filter(([key, value]) =>
    !["name", "cultivation", "location", "condition", "physicalCondition", "currentActivity", "stateSummary", "aliases"].includes(key)
      && (typeof value === "string" || typeof value === "number"),
  ).slice(0, 3);
  const typedProjection = projection as unknown as TimelineProjection;
  const typedPoint = point as unknown as TimelinePoint;
  const confidence = projectionConfidence(typedProjection, typedPoint);
  const stale = confidence === "stale";
  const changedFields = Array.isArray(projection.changedFields)
    ? projection.changedFields.filter((value): value is string => typeof value === "string")
    : [];
  const evidence = normalizeProjectionEvidence(
    projection.evidence as TimelineProjection["evidence"],
    asText(projection.sourceHash ?? point.sourceHash),
  );
  const chapterVersionId = asText(projection.chapterVersionId ?? point.chapterVersionId);
  const sourceHash = asText(projection.sourceHash ?? point.sourceHash);

  return (
    <article className="rounded-lg border border-slate-800 bg-slate-950/65 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="min-w-0 truncate text-sm font-semibold text-slate-100">{asText(projection.name) || t("Nhân vật chưa định danh", "Unnamed character")}</h4>
        {stale ? <span className="shrink-0 rounded-full border border-amber-400/30 bg-amber-400/[.07] px-2 py-0.5 text-[10px] font-medium text-amber-200">{t("Đã cũ · cần dựng lại", "Stale · needs rebuild")}</span> : null}
      </div>
      <p className="mt-1 text-[11px] leading-5 text-slate-500">
        {confidence === "author_confirmed" ? t("Tác giả đã xác nhận", "Author confirmed")
          : confidence === "settled_snapshot" ? t("Ảnh chụp tự sự đã chốt", "Settled narrative snapshot")
          : confidence === "provisional" ? t("Bản provisional — chính văn chưa chốt", "Provisional — manuscript not settled")
          : confidence === "stale" ? t("Bản chiếu cũ — đừng dùng làm trạng thái hiện hành", "Stale projection — do not use as current state")
          : t("AI suy ra · cần đối chiếu với chính văn", "AI-derived · verify against the manuscript")}
        {relevanceLabel(asText(projection.relevance) || undefined, t) ? ` · ${relevanceLabel(asText(projection.relevance) || undefined, t)}` : ""}
      </p>
      <dl className="mt-2 grid gap-1.5 text-xs text-slate-400">
        {cultivation && <div className="flex gap-2"><dt className="shrink-0 text-amber-200/75">{t("Tu vi", "Cultivation")}</dt><dd className="min-w-0">{cultivation}</dd></div>}
        {location && <div className="flex gap-2"><dt className="flex shrink-0 items-center gap-1 text-emerald-200/75"><MapPin className="h-3 w-3" />{t("Vị trí", "Location")}</dt><dd className="min-w-0">{location}</dd></div>}
        {condition && <div className="flex gap-2"><dt className="shrink-0 text-slate-300/70">{t("Tình trạng", "Condition")}</dt><dd className="min-w-0">{condition}</dd></div>}
        {currentActivity && <div className="flex gap-2"><dt className="shrink-0 text-info/75">{t("Đang làm", "Current activity")}</dt><dd className="min-w-0">{currentActivity}</dd></div>}
        {stateSummary && <div className="pt-1 leading-5 text-slate-300">{stateSummary}</div>}
        {extraEntries.map(([key, value]) => <div key={key} className="flex gap-2"><dt className="shrink-0 text-slate-500">{key}</dt><dd className="min-w-0">{asText(value)}</dd></div>)}
      </dl>
      {changedFields.length ? <div className="mt-2 flex flex-wrap gap-1">{changedFields.map((field) => <span key={field} className="rounded-full border border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-400">{field}</span>)}</div> : null}
      {evidence.length ? (
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-[11px] font-medium text-slate-400 hover:text-slate-200">{t("Bằng chứng & phiên bản", "Evidence & version")} ({evidence.length})</summary>
          <ol className="mt-1 grid gap-1.5">
            {evidence.map((item, index) => (
              <li key={`${item.sourceRef ?? ""}-${index}`} className="border-l border-emerald-400/25 pl-2 text-[11px] leading-5 text-slate-400">
                {asText(item.excerptOrRange) || asText(item.sourceRef) || t("Chưa có trích đoạn", "No excerpt")}
                {asText(item.sourceRef) && asText(item.excerptOrRange) ? <span className="block font-mono text-[10px] text-slate-600">{asText(item.sourceRef)}</span> : null}
              </li>
            ))}
          </ol>
          {chapterVersionId || sourceHash ? <p className="mt-2 font-mono text-[10px] leading-4 text-slate-600">{t("Phiên bản chính văn", "Manuscript version")}: {chapterVersionId ? `v${shortVersion(chapterVersionId)}` : ""}{chapterVersionId && sourceHash ? " · " : ""}{sourceHash ? `hash ${shortVersion(sourceHash)}` : ""}</p> : null}
        </details>
      ) : <p className="mt-2 text-[11px] text-amber-200/80">{t("Chưa có bằng chứng cho bản chiếu này.", "No evidence recorded for this projection.")}</p>}
      {asText(projection.characterSourcePath) && onOpenSource ? <button type="button" onClick={() => onOpenSource(asText(projection.characterSourcePath))} className="mt-2 text-left text-[11px] text-emerald-300 hover:text-emerald-200">{t("Mở hồ sơ gốc", "Open character profile")}</button> : null}
      {onEdit ? <button type="button" onClick={onEdit} className="mt-2 block text-left text-[11px] text-info hover:text-info">{t("Sửa / xác nhận trạng thái", "Correct / confirm state")}</button> : null}
    </article>
  );
}

function ActiveTimelineHero({
  point,
  stale,
  outlineLabels,
}: {
  point: ChapterTimelinePoint | null;
  stale: boolean;
  outlineLabels: Map<string, string>;
}) {
  const { t } = useUiLanguage();
  if (!point) {
    return (
      <div className="border border-dashed border-slate-800 bg-slate-950/25 px-4 py-5">
        <div className="editorial-kicker text-emerald-300">{t("Hiện tại thế giới", "Story present")}</div>
        <h3 className="mt-1 text-base font-semibold text-slate-100">{t("Chưa có Nút hiện hành", "No Active Node yet")}</h3>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">{t("Khi có chương đã viết, mốc mới nhất sẽ trở thành điểm neo liền mạch của thế giới truyện.", "Once a written chapter exists, the latest written point becomes the story world's continuity anchor.")}</p>
      </div>
    );
  }

  const outline = (point.outlineNodeIds ?? []).map((id) => outlineLabels.get(id) || id).join(" · ");
  return (
    <section className="relative overflow-hidden border border-emerald-400/35 bg-emerald-950/10 px-4 py-4 sm:px-5">
      <div className="absolute inset-y-0 left-0 w-1 bg-emerald-300/70" aria-hidden="true" />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[.12em] text-emerald-300"><Orbit className="h-3.5 w-3.5" />{t("Nút hiện hành · Hiện tại thế giới", "Active Node · Story present")}</span>
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${stale ? "border-amber-400/25 bg-amber-400/[.07] text-amber-200" : "border-emerald-400/25 bg-emerald-300/[.06] text-emerald-200"}`}>{stale ? t("Cần đồng bộ", "Sync required") : t("Đã đồng bộ", "In sync")}</span>
          </div>
          <h3 className="mt-2 text-lg font-semibold text-slate-50 sm:text-xl">{t(`Chương ${point.chapter}`, `Chapter ${point.chapter}`)}{point.title ? <span className="font-normal text-slate-400"> · {asText(point.title)}</span> : null}</h3>
          <p className="mt-1 text-xs text-slate-500">{outline || t("Ngoài dàn ý", "Unassigned outline")} · {sourceStatusLabel(point.sourceStatus, t)}</p>
          {point.summary ? <p className="mt-2 line-clamp-2 max-w-4xl text-sm leading-6 text-slate-300">{asText(point.summary)}</p> : null}
        </div>
        <div className="shrink-0 text-xs text-slate-400">
          {point.projections?.length ?? 0} {t("bản chiếu nhân vật", "character projections")}
        </div>
      </div>
    </section>
  );
}

function TimelineRail({ points, selectedChapter, onSelect }: {
  points: ChapterTimelinePoint[];
  selectedChapter: number | null;
  onSelect: (chapter: number) => void;
}) {
  const { t } = useUiLanguage();
  const ordered = [...points].sort((a, b) => a.chapter - b.chapter);
  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex min-w-max items-start px-1 py-2" role="listbox" aria-label={t("Chọn chương trên timeline", "Select a timeline chapter")}>
        {ordered.map((point, index) => {
          const planned = point.sourceStatus === "planned";
          const selected = selectedChapter === point.chapter;
          return (
            <div key={point.chapter} className="flex items-start">
              <button type="button" role="option" aria-selected={selected} onClick={() => onSelect(point.chapter)} className="w-24 text-center sm:w-28">
                <span className={`mx-auto grid h-9 w-9 place-items-center rounded-full border font-mono text-[11px] font-semibold ${point.isCurrent ? "border-emerald-300 bg-emerald-300/15 text-emerald-100 shadow-[0_0_0_4px_rgba(52,211,153,0.08)]" : selected ? "border-emerald-300/60 bg-emerald-300/10 text-emerald-100" : planned ? "border-slate-700 border-dashed bg-slate-950 text-slate-600" : "border-slate-700 bg-slate-900 text-slate-300"}`}>{String(point.chapter).padStart(3, "0")}</span>
                <span className={`mt-2 block text-[11px] font-medium ${point.isCurrent ? "text-emerald-300" : selected ? "text-emerald-200" : planned ? "text-slate-600" : "text-slate-400"}`}>{point.isCurrent ? t("HIỆN TẠI", "ACTIVE") : sourceStatusLabel(point.sourceStatus, t)}</span>
              </button>
              {index < ordered.length - 1 ? <div className={`mt-[17px] h-px w-5 sm:w-8 ${point.isCurrent ? "bg-gradient-to-r from-emerald-400/70 to-slate-700" : "bg-slate-800"}`} aria-hidden="true" /> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function OutlineChapterTimeline({ data, onOpenSource, onCorrectionSaved }: { data: ProjectDashboard; onOpenSource?: (path: string) => void; onCorrectionSaved?: () => Promise<unknown> }) {
  const { t } = useUiLanguage();
  const [showConnections, setShowConnections] = useState(false);
  const [correction, setCorrection] = useState<CorrectionDraft | null>(null);
  const [correctionSaving, setCorrectionSaving] = useState(false);
  const [correctionError, setCorrectionError] = useState("");
  const { chapterTimeline, outlineId, setOutlineId, outlineLabels, outlineIds, filteredPoints, hasOlderPoints, showOlderPoints } = useOutlineChapterTimeline(data);
  const allPoints = chapterTimeline.chapters as unknown as ChapterTimelinePoint[];
  const activePoint = allPoints.find((point) => point.isCurrent)
    ?? allPoints.find((point) => point.chapter === chapterTimeline.latestChapter)
    ?? null;
  // §7: selecting a chapter shows the projections of exactly that chapter.
  // Defaults to the Active Node; planned chapters show no prose projection.
  const [selectedChapter, setSelectedChapter] = useState<number | null>(null);
  const effectiveSelectedChapter = selectedChapter ?? activePoint?.chapter ?? null;
  const activeProjectionIds = new Set((activePoint?.projections ?? []).map((row) => `projection:${asText(row.id)}`));
  const connectionEdges = data.storyGraph.edges.filter((edge) => activeProjectionIds.has(edge.from));
  const connectionNodeIds = new Set([...activeProjectionIds, ...connectionEdges.flatMap((edge) => [edge.from, edge.to])]);
  const connectionNodes = data.storyGraph.nodes.filter((node) => connectionNodeIds.has(node.id));
  const detailChapter = filteredPoints.some((point) => point.chapter === effectiveSelectedChapter)
    ? effectiveSelectedChapter
    : filteredPoints[0]?.chapter ?? null;
  const editProjection = (chapter: number, projection: NonNullable<ChapterTimelinePoint["projections"]>[number]) => {
    const state = projection.stateAfterChapter ?? {};
    const initial = Object.fromEntries(CORRECTION_FIELDS.map((field) => [field, asText(state[field])])) as Record<CorrectionField, string>;
    setCorrection({ chapter, characterId: asText(projection.characterId), expectedRevision: Number(projection.correctionRevision ?? 0),
      initial, values: { ...initial }, note: "" });
    setCorrectionError("");
  };
  const saveCorrection = async () => {
    if (!correction) return;
    const patch = Object.fromEntries(CORRECTION_FIELDS.filter((field) => correction.values[field].trim() !== correction.initial[field].trim())
      .map((field) => [field, correction.values[field].trim() || null])) as Record<CorrectionField, string | null>;
    if (!Object.keys(patch).length) patch.stateSummary = correction.values.stateSummary.trim() || null;
    setCorrectionSaving(true);
    setCorrectionError("");
    try {
      await saveAuthorProjectionCorrection({ data: { projectId: data.project.id, chapter: correction.chapter,
        characterId: correction.characterId, expectedRevision: correction.expectedRevision, patch, note: correction.note } });
      await onCorrectionSaved?.();
      setCorrection(null);
    } catch (error) {
      setCorrectionError(error instanceof Error ? error.message : t("Không lưu được bản sửa.", "Could not save correction."));
    } finally {
      setCorrectionSaving(false);
    }
  };

  return (
    <Panel title={t("Dòng thời gian theo dàn ý và chương", "Outline and chapter timeline")} icon={<Orbit className="h-4 w-4" />}>
      <div className="grid gap-4">
        <ActiveTimelineHero point={activePoint} stale={chapterTimeline.stale} outlineLabels={outlineLabels} />

        {activeProjectionIds.size > 0 ? <div>
          <button type="button" onClick={() => setShowConnections((value) => !value)} aria-expanded={showConnections} className="rounded-md border border-emerald-400/30 px-3 py-2 text-xs text-emerald-200 hover:bg-emerald-400/10">{showConnections ? t("Ẩn liên kết hình chiếu", "Hide projection connections") : t("Xem liên kết hình chiếu", "View projection connections")}</button>
          {showConnections ? <div className="mt-3"><StoryGraphCanvas nodes={connectionNodes} edges={connectionEdges} compact onSelect={(node) => { const sourcePath = asText(node.provenance.sourceFile); if (sourcePath) onOpenSource?.(sourcePath); }} /></div> : null}
        </div> : null}

        <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 bg-card/95 py-2 backdrop-blur">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-slate-400">
            <Clock3 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span className="shrink-0">{t("Chọn chương nhanh", "Jump to chapter")}</span>
            <select
              value={detailChapter ?? ""}
              onChange={(event) => setSelectedChapter(Number(event.target.value) || null)}
              className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-300/50"
            >
              {filteredPoints.map((point) => (
                <option key={point.chapter} value={point.chapter}>
                  {t(`Chương ${point.chapter}`, `Chapter ${point.chapter}`)}{point.title ? ` · ${asText(point.title)}` : ""}{point.isCurrent ? ` · ${t("hiện tại", "current")}` : ""}
                </option>
              ))}
            </select>
          </label>
          {activePoint ? (
            <button type="button" onClick={() => setSelectedChapter(activePoint.chapter)} className="min-h-11 shrink-0 rounded-md border border-emerald-400/30 px-3 text-xs text-emerald-200 hover:bg-emerald-400/10">
              {t("Về chương hiện tại", "Go to current chapter")}
            </button>
          ) : null}
          <label className="flex shrink-0 items-center gap-2 text-xs text-slate-400">
            <span>{t("Dàn ý", "Outline")}</span>
            <select value={outlineId} onChange={(event) => setOutlineId(event.target.value)} className="max-w-[min(70vw,22rem)] rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-300/50">
              <option value="all">{t("Tất cả dàn ý", "All outlines")}</option>
              {outlineIds.map((id) => <option key={id} value={id}>{outlineLabels.get(id) || id}</option>)}
              <option value="__unassigned__">{t("Chưa gắn dàn ý", "No outline assigned")}</option>
            </select>
          </label>
        </div>

        {chapterTimeline.stale && <div className="rounded-md border border-amber-500/25 bg-amber-500/[.06] px-3 py-2 text-xs text-amber-100/80">{t("Dòng thời gian trạng thái chưa khớp nguồn mới nhất. Hãy đồng bộ để bổ sung hoặc làm mới bản chiếu chương.", "The character timeline is behind current source. Sync the timeline to backfill or refresh chapter projections.")}</div>}
        {!filteredPoints.length ? (
          <div className="rounded-md border border-dashed border-slate-800 px-4 py-7 text-center text-sm text-slate-500">
            {t("Chưa có chương phù hợp với bộ lọc dòng thời gian hiện tại.", "No chapters match the current timeline filter.")}
          </div>
        ) : (
          <>
            <TimelineRail points={filteredPoints} selectedChapter={effectiveSelectedChapter} onSelect={setSelectedChapter} />
            {outlineId !== "all" && activePoint && !filteredPoints.some((point) => point.chapter === activePoint.chapter) ? <p className="text-[11px] text-slate-500">{t(`Nút hiện hành ở Chương ${activePoint.chapter} không thuộc dàn ý đang lọc nên chỉ xuất hiện trong phần Hiện tại thế giới phía trên.`, `Active Node Chapter ${activePoint.chapter} is outside the selected outline, so it remains visible only in the Story present block above.`)}</p> : null}
            <div className="grid gap-2">
              {filteredPoints.filter((point) => point.chapter === detailChapter).map((point) => {
                const isSelected = true;
                const versionId = asText(point.chapterVersionId);
                const sourceHash = asText(point.sourceHash);
                return (
                <details key={point.chapter} open={isSelected} onToggle={(event) => { setSelectedChapter(event.currentTarget.open ? point.chapter : null); }} className={`group rounded-lg border ${point.isCurrent ? "border-emerald-400/45 bg-emerald-950/10" : point.sourceStatus === "planned" ? "border-dashed border-slate-800 bg-slate-950/20" : "border-slate-800 bg-slate-950/35"}`}>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md font-mono text-xs ${point.isCurrent ? "bg-emerald-300/15 text-emerald-200" : point.sourceStatus === "planned" ? "border border-dashed border-slate-700 bg-transparent text-slate-600" : "bg-slate-800 text-slate-400"}`}>{String(point.chapter).padStart(3, "0")}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-100">{asText(point.title) || t(`Chương ${point.chapter}`, `Chapter ${point.chapter}`)}</span>
                        <span className="mt-1 block text-[11px] text-slate-500">{(point.outlineNodeIds ?? []).map((id) => outlineLabels.get(id) || id).join(" · ") || t("Ngoài dàn ý", "Unassigned outline")}</span>
                      </span>
                    </div>
                    <span className="flex items-center gap-2 text-[11px] uppercase tracking-wide">
                      {point.isCurrent ? <span className="rounded-full border border-emerald-400/35 bg-emerald-300/10 px-2 py-1 font-semibold text-emerald-200">{t("Đang hiện tại", "Active now")} · {sourceStatusLabel(point.sourceStatus, t)}</span> : <span className="rounded-full border border-slate-700 px-2 py-1 text-slate-500">{sourceStatusLabel(point.sourceStatus, t)}</span>}
                      <span className="text-slate-500">{point.projections?.length ?? 0} {t("hình chiếu", "projections")}</span>
                    </span>
                  </summary>
                  <div className="border-t border-slate-800/80 px-4 py-4">
                    {point.summary && <p className="mb-3 max-w-4xl text-xs leading-5 text-slate-400">{asText(point.summary)}</p>}
                    {point.projectionStatus && point.sourceStatus !== "planned" ? <p className="mb-2 text-[11px] text-slate-500">{t("World State sau chương", "World State after chapter")}: {point.projectionStatus === "current" ? t("Đã dựng · dùng cho chương kế tiếp", "Ready for the next chapter") : point.projectionStatus === "stale" ? t("Cần dựng lại", "Needs rebuild") : point.projectionStatus === "failed" ? t("Cần xử lý định danh hoặc bằng chứng", "Identity or evidence needs review") : t("Chưa xác định", "Not determined yet")}</p> : null}
                    {versionId || sourceHash ? <p className="mb-2 font-mono text-[10px] text-slate-600">{t("Phiên bản chính văn của mốc này", "Manuscript version of this point")}: {versionId ? `v${shortVersion(versionId)}` : ""}{versionId && sourceHash ? " · " : ""}{sourceHash ? `hash ${shortVersion(sourceHash)}` : ""}</p> : null}
                    {point.projections?.length ? (
                      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{point.projections.map((projection) => <CharacterProjection key={asText(projection.id)} projection={projection} point={point} onOpenSource={onOpenSource} onEdit={point.projectionStatus === "current" && onCorrectionSaved && asText(projection.characterSourcePath) ? () => editProjection(point.chapter, projection) : undefined} />)}</div>
                    ) : <p className="text-xs text-slate-500">{point.sourceStatus === "planned" ? t("Chương chưa có chính văn để lập hình chiếu trạng thái.", "No manuscript exists yet for this chapter's state projection.") : t("Chưa có hình chiếu nhân vật cho chương này.", "No character projection has been generated for this chapter.")}</p>}
                    {point.unresolvedCharacters?.length ? <p className="mt-2 text-xs text-amber-200">{t("Cần xác nhận nhân vật", "Character identity needs review")}: {point.unresolvedCharacters.join(", ")}</p> : null}
                    {point.unresolvedCorrections?.length ? <p className="mt-2 text-xs text-amber-200">{t("Bản sửa cần xác nhận lại theo chính văn mới", "Corrections need review against the revised manuscript")}: {point.unresolvedCorrections.join(", ")}</p> : null}
                    {correction?.chapter === point.chapter ? <form onSubmit={(event) => { event.preventDefault(); void saveCorrection(); }} className="mt-3 grid gap-3 rounded-md border border-info/25 bg-info/10 p-3">
                      <p className="text-xs font-semibold text-info">{t("Sửa hoặc xác nhận World State của nhân vật ở chương này", "Correct or confirm this character’s World State for this chapter")}</p>
                      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{CORRECTION_FIELDS.map((field) => <label key={field} className="grid gap-1 text-[11px] text-slate-400"><span>{field === "cultivation" ? t("Cấp độ", "Level") : field === "location" ? t("Nơi ở", "Location") : field === "condition" ? t("Tình trạng", "Condition") : field === "currentActivity" ? t("Đang làm", "Current activity") : field === "goal" ? t("Mục tiêu", "Goal") : t("Tóm tắt trạng thái", "State summary")}</span><input value={correction.values[field]} onChange={(event) => setCorrection((draft) => draft ? { ...draft, values: { ...draft.values, [field]: event.target.value } } : null)} maxLength={field === "stateSummary" ? 2000 : 500} className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-info/50" /></label>)}</div>
                      <label className="grid gap-1 text-[11px] text-slate-400"><span>{t("Ghi chú xác nhận", "Confirmation note")}</span><input value={correction.note} onChange={(event) => setCorrection((draft) => draft ? { ...draft, note: event.target.value } : null)} maxLength={2000} className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-info/50" /></label>
                      {correctionError ? <p role="alert" className="text-xs text-amber-200">{correctionError}</p> : null}
                      <div className="flex gap-2"><button type="submit" disabled={correctionSaving} className="rounded-md border border-info/40 px-3 py-1.5 text-xs text-info disabled:opacity-40">{correctionSaving ? t("Đang lưu…", "Saving…") : t("Lưu bản sửa", "Save correction")}</button><button type="button" onClick={() => setCorrection(null)} className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-400">{t("Hủy", "Cancel")}</button></div>
                    </form> : null}
                    {point.sourceFiles?.[0] && onOpenSource ? <button type="button" onClick={() => onOpenSource(point.sourceFiles![0])} className="mt-2 text-left text-[11px] text-emerald-300 hover:text-emerald-200">{t("Mở chính văn chương", "Open chapter manuscript")}{versionId ? ` · v${shortVersion(versionId)}` : ""}</button> : null}
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-600"><Sparkles className="h-3 w-3" />{asText(point.derivedFrom) === "settled-narrative-snapshot" ? t("Lấy từ ảnh chụp tự sự đã chốt", "From settled narrative snapshot") : asText(point.derivedFrom) === "carried-forward" ? t("Tạm kế thừa trạng thái từ mốc đã viết gần nhất; chưa phải chính văn chương này", "State carried from the latest written point; this chapter has no manuscript yet") : asText(point.derivedFrom) === "planned-no-state" ? t("Chương dự kiến; chưa có trạng thái nhân vật từ chính văn", "Planned chapter; no character state from manuscript yet") : t("Bản chiếu do AI suy ra · cần đối chiếu với chính văn", "AI-derived projection · verify against the manuscript")}</div>
                  </div>
                </details>
                );
              })}
            </div>
            {hasOlderPoints ? <button type="button" onClick={showOlderPoints} className="justify-self-start rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/60">{t("Tải thêm chương cũ", "Load older chapters")}</button> : null}
          </>
        )}
        <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-[11px] text-slate-500">
          <span>{t("Mốc mới nhất", "Latest point")}: {chapterTimeline.latestChapter ? `Chương ${chapterTimeline.latestChapter}` : "—"}</span>
          <span>{chapterTimeline.stale ? t("Cần đồng bộ", "Sync required") : t("Dẫn xuất từ nguồn dự án", "Derived from project source")}</span>
        </div>
      </div>
    </Panel>
  );
}
