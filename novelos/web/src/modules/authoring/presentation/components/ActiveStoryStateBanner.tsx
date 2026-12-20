import { Orbit, TriangleAlert, Users } from "lucide-react";
import type { JsonObject, ProjectDashboard } from "@/modules/studio/domain/studio.types";
import {
  splitChapterCharacterContext,
  type TimelinePoint,
} from "@/modules/studio/domain/projection-known-state";
import { useUiLanguage } from "@/shared/i18n/ui-language";

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asText(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function shortVersion(value: string) {
  return value.length > 12 ? value.slice(0, 12) : value;
}

function activeTimelinePoint(data: ProjectDashboard) {
  const { chapters, latestChapter } = data.inspector.chapterTimeline;
  return chapters.find((point) => point.isCurrent === true)
    ?? chapters.find((point) => asNumber(point.chapter) === latestChapter)
    ?? null;
}

export function ActiveStoryStateBanner({ data }: { data: ProjectDashboard }) {
  const { t } = useUiLanguage();
  const timeline = data.inspector.chapterTimeline;
  const activePoint = activeTimelinePoint(data);
  const activeChapter = asNumber(activePoint?.chapter) ?? timeline.latestChapter;
  const title = asText(activePoint?.title);
  const summary = asText(activePoint?.summary);
  const hasActivePoint = activeChapter > 0;
  // §7/§8: `projections` is the per-chapter set (characters related to the
  // Active chapter). The legacy `characters` array is a CUMULATIVE state
  // set — counting it here used to overstate "projections of this chapter".
  const activeProjections = Array.isArray(activePoint?.projections) ? activePoint.projections : [];
  const activeVersionId = asText(activePoint?.chapterVersionId);
  const activeSourceHash = asText(activePoint?.sourceHash);
  const activeStale = activePoint?.projectionStatus === "stale"
    || activePoint?.projectionStatus === "failed"
    || (typeof activePoint?.stale === "boolean" && activePoint.stale === true);
  // §7 editor context: what the NEXT chapter (active + 1) may build on.
  // Two lists, never one merged render list:
  //   (1) characters related to the Active chapter — their projections;
  //   (2) latest known state of other characters, each from an OLDER
  //       chapter — these characters did NOT appear in the Active chapter.
  const nextChapterContext = hasActivePoint
    ? splitChapterCharacterContext(
      timeline.chapters as unknown as TimelinePoint[], activeChapter)
    : null;
  const knownElsewhere = nextChapterContext?.knownElsewhere ?? [];

  return (
    <section aria-label={t("Trạng thái hiện tại của thế giới truyện", "Current story state")} className="mb-3 border border-emerald-400/20 bg-emerald-950/[.08] px-3 py-3 sm:px-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[.12em] text-emerald-300">
            <Orbit className="h-3.5 w-3.5" />
            {t("Dòng thời gian hiện hành · Hiện tại thế giới", "Active Timeline · Story present")}
          </span>
          {timeline.stale ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/[.07] px-2 py-0.5 text-[11px] font-medium text-amber-200">
              <TriangleAlert className="h-3 w-3" />
              {t("Cần đồng bộ", "Sync required")}
            </span>
          ) : hasActivePoint ? (
            <span className="rounded-full border border-emerald-400/25 bg-emerald-300/[.06] px-2 py-0.5 text-[11px] font-medium text-emerald-200">
              {t("Đã đồng bộ", "In sync")}
            </span>
          ) : null}
          {hasActivePoint && activeStale ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/[.07] px-2 py-0.5 text-[11px] font-medium text-amber-200">
              <TriangleAlert className="h-3 w-3" />
              {t("Bản chiếu Active đã cũ", "Active projections are stale")}
            </span>
          ) : null}
        </div>

        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h2 className="text-sm font-semibold text-foreground sm:text-base">
            {hasActivePoint ? t(`Chương ${activeChapter}`, `Chapter ${activeChapter}`) : t("Chưa có nút hiện hành", "No active node yet")}
            {title ? <span className="font-normal text-muted-foreground"> · {title}</span> : null}
          </h2>
          {hasActivePoint ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Users className="h-3.5 w-3.5" />
              {activeProjections.length} {t("hình chiếu nhân vật", "character projections")}
            </span>
          ) : null}
        </div>

        <p className="mt-1 max-w-4xl text-xs leading-5 text-muted-foreground">
          {hasActivePoint
            ? t("Đây là mốc liền mạch gần nhất của thế giới truyện. Ngữ cảnh cho chương tiếp theo phải bắt đầu từ mốc này.", "This is the story world's latest continuity anchor. Context for the next chapter should start from this point.")
            : t("Chương có chính văn đầu tiên sẽ trở thành mốc hiện tại của thế giới truyện.", "The first written chapter will become the story world's current point.")}
        </p>
        {summary ? <p className="mt-1 line-clamp-2 max-w-4xl text-xs leading-5 text-foreground/75">{summary}</p> : null}
        {hasActivePoint && (activeVersionId || activeSourceHash) ? <p className="mt-1 font-mono text-[11px] text-muted-foreground/80">{t("Ngữ cảnh đang dùng bản chiếu từ", "Context uses projections from")} {t(`Chương ${activeChapter}`, `Chapter ${activeChapter}`)}{activeVersionId ? ` · v${shortVersion(activeVersionId)}` : ""}{activeSourceHash ? ` · hash ${shortVersion(activeSourceHash)}` : ""}</p> : null}

        {hasActivePoint && nextChapterContext ? (
          <div className="mt-3 grid gap-3 border-t border-emerald-400/10 pt-3 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-foreground">{t(`Chuẩn bị Chương ${activeChapter + 1} · Nhân vật liên quan ở Chương ${activeChapter}`, `Preparing Chapter ${activeChapter + 1} · Characters related to Chapter ${activeChapter}`)}</h3>
              {nextChapterContext.relatedHere.length ? (
                <ul className="mt-1.5 grid gap-1">
                  {nextChapterContext.relatedHere.map((projection) => (
                    <li key={asText(projection.id)} className="text-xs leading-5 text-muted-foreground">
                      <span className="font-medium text-foreground/90">{asText(projection.name) || asText(projection.characterId)}</span>
                      {asText(projection.stateAfterChapter?.location) ? ` — ${asText(projection.stateAfterChapter?.location)}` : ""}
                      <span className="font-mono text-[10px] text-muted-foreground/70"> · {t(`Chương ${activeChapter}`, `Chapter ${activeChapter}`)}{activeVersionId ? ` · v${shortVersion(activeVersionId)}` : ""}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-1.5 text-xs leading-5 text-amber-200/90">{t("Chưa xác định World State cho chương Active — chưa có bản chiếu nào để đưa vào ngữ cảnh chương kế.", "World State is not determined for the Active chapter yet — there is no projection to carry into the next chapter's context.")}</p>}
            </div>
            <div>
              <h3 className="text-xs font-semibold text-foreground">{t("Trạng thái gần nhất đã biết — từ chương cũ hơn", "Latest known state — from older chapters")}</h3>
              {knownElsewhere.length ? (
                <ul className="mt-1.5 grid gap-1">
                  {knownElsewhere.map((row) => (
                    <li key={row.characterId} className="text-xs leading-5 text-muted-foreground">
                      <span className="font-medium text-foreground/90">{row.name}</span>
                      {asText(row.stateAfterChapter?.location) ? ` — ${asText(row.stateAfterChapter?.location)}` : ""}
                      <span className="font-mono text-[10px] text-muted-foreground/70"> · {t(`từ Chương ${row.sourceChapter}`, `from Chapter ${row.sourceChapter}`)}{row.chapterVersionId ? ` · v${shortVersion(row.chapterVersionId)}` : ""}</span>
                      {row.stale ? <span className="ml-1 font-medium text-amber-200">{t("· đã cũ", "· stale")}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{t("Không có nhân vật nào khác có trạng thái đã biết trước chương Active.", "No other character has a known state before the Active chapter.")}</p>}
              <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground/80">{t("Các nhân vật ở danh sách này KHÔNG xuất hiện ở chương Active; đây chỉ là trạng thái gần nhất đã biết của họ, không phải nhân vật liên quan ở chương hiện tại.", "Characters in this list did NOT appear in the Active chapter; this is only their latest known state, not characters related to the current chapter.")}</p>
            </div>
          </div>
        ) : null}
        <p className="mt-1.5 font-mono text-[11px] uppercase tracking-[.08em] text-muted-foreground/70">
          {t("Chi tiết: Cẩm nang truyện → Dòng thời gian", "Details: Story Bible → Timeline")}
        </p>
      </div>
    </section>
  );
}
