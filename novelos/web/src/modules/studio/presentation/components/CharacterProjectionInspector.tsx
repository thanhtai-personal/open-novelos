import { Activity, MapPin, Orbit, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { JsonObject, ProjectDashboard } from "@/modules/studio/domain/studio.types";
import {
  knownStateBeforeChapter,
  type TimelinePoint,
} from "@/modules/studio/domain/projection-known-state";
import { textOf } from "@/modules/studio/presentation/utils/studio-formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type TimelinePointRow = JsonObject & {
  chapter?: number;
  title?: string;
  sourceStatus?: string;
  isCurrent?: boolean;
  projectionStatus?: string;
  sourceFiles?: string[];
  projections?: JsonObject[];
};

type ProjectionRow = {
  chapter: number;
  title: string;
  isCurrent: boolean;
  projectionStatus: string;
  sourceFile?: string;
  chapterVersionId?: string;
  sourceHash?: string;
  stale: boolean;
  reviewStatus: string;
  derivedFrom: string;
  evidenceExcerpt?: string;
  character: JsonObject;
};

// §7: never link by name/alias at the display layer. A projection belongs
// to this profile only when its stable characterId matches the profile id,
// or its characterSourcePath matches the profile source path (Local
// path-hash ids). A projection with neither key is unmatched — it is shown
// nowhere here instead of being guessed onto a look-alike name.
function matchesCharacter(profile: JsonObject, projection: JsonObject) {
  const profileId = textOf(profile, "id");
  const projectionId = textOf(projection, "characterId");
  if (profileId && projectionId && profileId === projectionId) return true;
  const sourcePath = (profile.source && typeof profile.source === "object" ? textOf(profile.source as JsonObject, "path") : "")
    || (Array.isArray(profile.derivedFrom) ? String(profile.derivedFrom[0] ?? "") : "");
  if (sourcePath && sourcePath === textOf(projection, "characterSourcePath")) return true;
  return false;
}

function profileSourcePath(profile: JsonObject) {
  return (profile.source && typeof profile.source === "object" ? textOf(profile.source as JsonObject, "path") : "")
    || (Array.isArray(profile.derivedFrom) ? String(profile.derivedFrom[0] ?? "") : "");
}

function projectionHistory(data: ProjectDashboard, profile: JsonObject): ProjectionRow[] {
  return (data.inspector.chapterTimeline.chapters as TimelinePointRow[])
    .filter((point) => point.sourceStatus !== "planned" && Number.isInteger(point.chapter))
    .flatMap((point) => {
      const projection = (point.projections ?? []).find((row) => matchesCharacter(profile, row));
      if (!projection) return [];
      const evidence = Array.isArray(projection.evidence) ? projection.evidence[0] : null;
      const evidenceExcerpt = evidence && typeof evidence === "object"
        ? textOf(evidence as JsonObject, "excerptOrRange") || textOf(evidence as JsonObject, "sourceRef")
        : typeof evidence === "string" ? evidence : "";
      const stale = projection.stale === true
        || !["current", "partial"].includes(typeof point.projectionStatus === "string" ? point.projectionStatus : "missing");
      return [{
        chapter: Number(point.chapter),
        title: typeof point.title === "string" ? point.title : "",
        isCurrent: point.isCurrent === true,
        projectionStatus: typeof point.projectionStatus === "string" ? point.projectionStatus : "missing",
        sourceFile: Array.isArray(point.sourceFiles) ? String(point.sourceFiles[0] ?? "") : "",
        chapterVersionId: textOf(projection, "chapterVersionId")
          || (typeof point.chapterVersionId === "string" ? point.chapterVersionId : ""),
        sourceHash: textOf(projection, "sourceHash")
          || (typeof point.sourceHash === "string" ? point.sourceHash : ""),
        stale,
        reviewStatus: textOf(projection, "reviewStatus") || "derived",
        derivedFrom: textOf(projection, "derivedFrom") || "ai",
        evidenceExcerpt: evidenceExcerpt || undefined,
        character: { ...(projection.stateAfterChapter as JsonObject ?? {}), ...projection },
      }];
    })
    .sort((a, b) => b.chapter - a.chapter);
}

function shortVersion(value: string) {
  return value.length > 12 ? value.slice(0, 12) : value;
}

export function CharacterProjectionInspector({ data, character, onOpenSource }: {
  data: ProjectDashboard;
  character: JsonObject;
  /** Opens a source file (chapter manuscript) in the detail pane. */
  onOpenSource?: (path: string) => void;
}) {
  const { t } = useUiLanguage();
  const history = projectionHistory(data, character);
  const activeChapter = data.inspector.chapterTimeline.latestChapter;
  const latestProjection = activeChapter > 0 ? history.find((row) => row.chapter <= activeChapter) ?? null : null;
  const hasUnsettledChapter = latestProjection && (data.inspector.chapterTimeline.chapters as TimelinePointRow[]).some((point) =>
    point.sourceStatus !== "planned" && Number(point.chapter) > latestProjection.chapter
      && Number(point.chapter) <= activeChapter && point.projectionStatus !== "current");
  const currentProjection = latestProjection?.projectionStatus === "current" && !hasUnsettledChapter ? latestProjection : null;
  const name = textOf(character, "name") || t("Nhân vật chưa đặt tên", "Unnamed character");

  // §7: known state at a chosen chapter — the latest valid projection of
  // exactly this characterId at or before that chapter, with its source
  // chapter named. It may come from an older chapter; that does not mean
  // the character is related to the chosen chapter.
  const writtenChapters = useMemo(() => (data.inspector.chapterTimeline.chapters as TimelinePointRow[])
    .filter((point) => point.sourceStatus !== "planned" && Number.isInteger(point.chapter))
    .map((point) => Number(point.chapter))
    .sort((a, b) => a - b), [data.inspector.chapterTimeline.chapters]);
  const [knownChapter, setKnownChapter] = useState<number | null>(null);
  const effectiveKnownChapter = knownChapter ?? activeChapter;
  const knownState = useMemo(() => {
    if (!effectiveKnownChapter || effectiveKnownChapter <= 0) return null;
    const points = data.inspector.chapterTimeline.chapters as unknown as TimelinePoint[];
    const profileId = textOf(character, "id");
    const sourcePath = profileSourcePath(character);
    const rows = knownStateBeforeChapter(points, effectiveKnownChapter, {
      ...(profileId ? { characterIds: [profileId] } : {}),
      ...(sourcePath ? { characterSourcePaths: [sourcePath] } : {}),
    });
    // knownStateBeforeChapter keys by projection.characterId; a Local
    // projection matched by source path still surfaces under its own id.
    return rows[0] ?? null;
  }, [data.inspector.chapterTimeline.chapters, effectiveKnownChapter, character]);
  const knownCharacter = knownState
    ? ({ ...knownState.stateAfterChapter } as JsonObject)
    : null;

  return (
    <div className="grid gap-4">
      <section className="border-t-2 border-jade bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="editorial-kicker text-jade">{t("Character Projection", "Character Projection")}</div>
            <h2 className="mt-1 text-xl font-semibold text-foreground">{name}</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 border border-jade/25 bg-jade/[.06] px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-[.1em] text-jade"><Orbit className="h-3.5 w-3.5" />{currentProjection ? t(`Hiện tại · Ch.${currentProjection.chapter}`, `Current · Ch.${currentProjection.chapter}`) : t("Chưa có bản chiếu hiện tại", "No current projection")}</span>
        </div>

        {currentProjection ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <ProjectionDatum label={t("Tu vi", "Cultivation")} value={textOf(currentProjection.character, "cultivation") || t("Chưa suy ra", "Not inferred")} />
            <ProjectionDatum label={t("Vị trí", "Location")} value={textOf(currentProjection.character, "location") || t("Chưa suy ra", "Not inferred")} icon={<MapPin className="h-3.5 w-3.5" />} />
            <ProjectionDatum label={t("Tình trạng", "Condition")} value={textOf(currentProjection.character, "condition", "physicalCondition") || t("Chưa suy ra", "Not inferred")} />
            <ProjectionDatum label={t("Đang làm", "Current activity")} value={textOf(currentProjection.character, "currentActivity") || t("Chưa xác định", "Unknown")} />
            <ProjectionDatum label={t("Mốc thời gian", "Timeline point")} value={currentProjection.title ? t(`Chương ${currentProjection.chapter} · ${currentProjection.title}`, `Chapter ${currentProjection.chapter} · ${currentProjection.title}`) : t(`Chương ${currentProjection.chapter}`, `Chapter ${currentProjection.chapter}`)} />
          </div>
        ) : (
          <p className="mt-4 border-l-2 border-amber-ink/60 pl-3 text-xs leading-5 text-muted-foreground">{latestProjection
            ? t("Bản chiếu gần nhất hoặc một chương sau đó chưa được cập nhật. Hãy xác định lại World State trước khi dùng làm ngữ cảnh viết tiếp.", "The latest projection or a later chapter has not been updated. Refresh World State before using it as writing context.")
            : t("Dòng thời gian chưa có bản chiếu đã viết cho nhân vật này tại hoặc trước Nút hiện hành. Hãy đồng bộ dòng thời gian sau khi chính văn có thay đổi cần phản ánh.", "The timeline has no written projection for this character at or before the Active Node. Sync the timeline after manuscript changes that should be reflected here.")}</p>
        )}
        {currentProjection && textOf(currentProjection.character, "stateSummary") ? <p className="mt-3 text-xs leading-5 text-muted-foreground">{textOf(currentProjection.character, "stateSummary")}</p> : null}
      </section>

      <details className="border border-border bg-panel">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 py-3 text-sm font-semibold text-foreground hover:text-jade">
          {t("Trạng thái đã biết tại chương", "Known state at chapter")}
        </summary>
        <header className="flex flex-wrap items-center justify-between gap-3 border-y border-border px-4 py-3">
          <p className="text-[11px] text-muted-foreground">{t("Bản chiếu hợp lệ gần nhất của đúng nhân vật này, tại hoặc trước chương đã chọn.", "The latest valid projection of exactly this character, at or before the selected chapter.")}</p>
          {writtenChapters.length ? <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t("Chương", "Chapter")}</span>
            <select value={effectiveKnownChapter || ""} onChange={(event) => setKnownChapter(Number(event.target.value) || null)} className="rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground outline-none">
              {writtenChapters.map((chapter) => <option key={chapter} value={chapter}>{t(`Chương ${chapter}`, `Chapter ${chapter}`)}</option>)}
            </select>
          </label> : null}
        </header>
        <div className="px-4 py-3">
          {!writtenChapters.length ? <p className="text-xs leading-5 text-muted-foreground">{t("Chưa có chương đã viết để tra trạng thái đã biết.", "No written chapter exists to look up known state.")}</p>
          : knownState ? (
            <div className="grid gap-2">
              <p className="text-xs leading-5 text-foreground">
                {knownState.sourceChapter === effectiveKnownChapter
                  ? t(`Trạng thái sau Chương ${knownState.sourceChapter} — nhân vật liên quan ở chương này.`, `State after Chapter ${knownState.sourceChapter} — the character is related to this chapter.`)
                  : t(`Trạng thái sau Chương ${knownState.sourceChapter} — nhân vật KHÔNG liên quan ở Chương ${effectiveKnownChapter}; đây là trạng thái gần nhất đã biết, không phải bản chiếu của chương đã chọn.`, `State after Chapter ${knownState.sourceChapter} — the character is NOT related to Chapter ${effectiveKnownChapter}; this is the latest known state, not a projection of the selected chapter.`)}
              </p>
              {knownState.stale ? <p className="text-xs font-medium text-amber-200">{t("Bản chiếu này đã cũ — đừng dùng làm trạng thái hiện hành khi chưa dựng lại.", "This projection is stale — do not use it as current state before rebuilding.")}</p> : null}
              <div className="grid gap-2 sm:grid-cols-2">
                <ProjectionDatum label={t("Tu vi", "Cultivation")} value={textOf(knownCharacter!, "cultivation") || t("Chưa suy ra", "Not inferred")} />
                <ProjectionDatum label={t("Vị trí", "Location")} value={textOf(knownCharacter!, "location") || t("Chưa suy ra", "Not inferred")} icon={<MapPin className="h-3.5 w-3.5" />} />
                <ProjectionDatum label={t("Tình trạng", "Condition")} value={textOf(knownCharacter!, "condition", "physicalCondition") || t("Chưa suy ra", "Not inferred")} />
                <ProjectionDatum label={t("Đang làm", "Current activity")} value={textOf(knownCharacter!, "currentActivity") || t("Chưa xác định", "Unknown")} />
              </div>
              <p className="font-mono text-[10px] text-muted-foreground">{t("Nguồn", "Source")}: {t(`Chương ${knownState.sourceChapter}`, `Chapter ${knownState.sourceChapter}`)}{knownState.chapterVersionId ? ` · v${shortVersion(knownState.chapterVersionId)}` : ""}{knownState.sourceHash ? ` · hash ${shortVersion(knownState.sourceHash)}` : ""} · {knownState.reviewStatus === "author_confirmed" ? t("tác giả đã xác nhận", "author confirmed") : t("chưa xác nhận", "not confirmed")}</p>
              {textOf(knownCharacter!, "stateSummary") ? <p className="text-xs leading-5 text-muted-foreground">{textOf(knownCharacter!, "stateSummary")}</p> : null}
            </div>
          ) : <p className="text-xs leading-5 text-muted-foreground">{t(`Chưa có bản chiếu nào của nhân vật này tại hoặc trước Chương ${effectiveKnownChapter}.`, `No projection of this character exists at or before Chapter ${effectiveKnownChapter}.`)}</p>}
        </div>
      </details>

      <details className="border border-border bg-panel">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold text-foreground hover:text-jade">
          <Activity className="h-4 w-4 text-indigo-300" />
          {t("Lịch sử bản chiếu", "Projection history")} · {history.length} {t("mốc đã viết", "written points")}
        </summary>
        <header className="flex items-center justify-end gap-3 border-y border-border px-4 py-3">
          {data.inspector.chapterTimeline.stale ? <span className="border border-amber-400/25 bg-amber-400/[.05] px-2 py-1 text-[11px] text-amber-200">{t("Dòng thời gian cần đồng bộ", "Timeline needs sync")}</span> : null}
        </header>
        {history.length ? (
          <ol className="max-h-[48dvh] overflow-auto">
            {history.map((row) => (
              <li key={row.chapter} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3 border-b border-border px-4 py-3 last:border-b-0">
                <div className={`grid h-8 w-8 place-items-center rounded-full border font-mono text-[11px] ${row.isCurrent ? "border-jade/40 bg-jade/10 text-jade" : "border-border bg-background text-muted-foreground"}`}>{String(row.chapter).padStart(3, "0")}</div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-medium text-foreground">{row.title || t(`Chương ${row.chapter}`, `Chapter ${row.chapter}`)}</span>{row.isCurrent ? <span className="font-mono text-[10px] uppercase tracking-[.1em] text-jade">{t("HIỆN HÀNH", "ACTIVE")}</span> : null}{row.projectionStatus !== "current" ? <span className="font-mono text-[10px] uppercase tracking-[.1em] text-amber-200">{row.projectionStatus === "failed" ? t("LỖI LIÊN KẾT", "LINK ERROR") : t("CẦN DỰNG LẠI", "NEEDS REBUILD")}</span> : null}{row.stale ? <span className="font-mono text-[10px] uppercase tracking-[.1em] text-amber-200">{t("ĐÃ CŨ", "STALE")}</span> : null}{row.reviewStatus === "author_confirmed" ? <span className="font-mono text-[10px] uppercase tracking-[.1em] text-jade">{t("ĐÃ XÁC NHẬN", "CONFIRMED")}</span> : null}</div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    {textOf(row.character, "cultivation") ? <span>{t("Tu vi", "Cultivation")}: <strong className="font-medium text-foreground/80">{textOf(row.character, "cultivation")}</strong></span> : null}
                    {textOf(row.character, "location") ? <span>{t("Vị trí", "Location")}: <strong className="font-medium text-foreground/80">{textOf(row.character, "location")}</strong></span> : null}
                  </div>
                  {textOf(row.character, "stateSummary") ? <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-muted-foreground">{textOf(row.character, "stateSummary")}</p> : null}
                  {row.evidenceExcerpt ? <p className="mt-1 border-l border-jade/30 pl-2 text-[11px] leading-5 text-muted-foreground">{t("Bằng chứng", "Evidence")}: {row.evidenceExcerpt}</p> : null}
                  {row.chapterVersionId || row.sourceHash ? <p className="mt-1 font-mono text-[10px] text-muted-foreground">{t("Phiên bản chính văn", "Manuscript version")}: {row.chapterVersionId ? `v${shortVersion(row.chapterVersionId)}` : ""}{row.chapterVersionId && row.sourceHash ? " · " : ""}{row.sourceHash ? `hash ${shortVersion(row.sourceHash)}` : ""}</p> : null}
                  {row.sourceFile && onOpenSource ? <button type="button" onClick={() => onOpenSource(row.sourceFile!)} className="mt-1.5 text-[11px] text-jade hover:underline">{t(`Mở chương nguồn · Chương ${row.chapter}`, `Open source chapter · Chapter ${row.chapter}`)}</button> : null}
                </div>
              </li>
            ))}
          </ol>
        ) : <div className="px-4 py-8 text-center text-xs text-muted-foreground"><UserRound className="mx-auto mb-2 h-5 w-5" />{t("Chưa có lịch sử projection cho nhân vật này.", "No projection history exists for this character yet.")}</div>}
      </details>
    </div>
  );
}

function ProjectionDatum({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return <div className="border border-border bg-background/60 px-3 py-2.5"><div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[.1em] text-muted-foreground">{icon}{label}</div><div className="mt-1 text-xs font-medium text-foreground">{value}</div></div>;
}
