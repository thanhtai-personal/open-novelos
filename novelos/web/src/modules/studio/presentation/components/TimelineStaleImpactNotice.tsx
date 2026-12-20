import { FileWarning, GitCommitHorizontal, ShieldCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { JsonObject, ProjectDashboard } from "@/modules/studio/domain/studio.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type TimelinePoint = JsonObject & {
  chapter?: number;
  sourceFiles?: string[];
  sourceStatus?: string;
  derivedFrom?: string;
};

type StaleImpact = {
  reason: "source_changed" | "knowledge_changed" | "timeline_shape_changed";
  changedFiles: string[];
  fromChapter: number | null;
  toChapter: number | null;
  affectedWrittenChapters: number;
  recoveryChapter: number | null;
};

function normalizePath(value: unknown) {
  return typeof value === "string" ? value.replaceAll("\\", "/").replace(/^\.\//, "") : "";
}

function inferStaleImpact(data: ProjectDashboard): StaleImpact | null {
  const timeline = data.inspector.chapterTimeline;
  if (!timeline.stale) return null;

  const points = (timeline.chapters as TimelinePoint[])
    .filter((point) => Number.isInteger(point.chapter) && Number(point.chapter) > 0)
    .sort((a, b) => Number(a.chapter) - Number(b.chapter));
  const changedFiles = data.knowledge.changedFiles
    .map((row) => normalizePath(row.path))
    .filter(Boolean);
  const changedSet = new Set(changedFiles);
  const directlyChangedPoints = points.filter((point) =>
    (point.sourceFiles ?? []).some((sourceFile) => changedSet.has(normalizePath(sourceFile))),
  );

  if (directlyChangedPoints.length) {
    const fromChapter = Math.min(...directlyChangedPoints.map((point) => Number(point.chapter)));
    const recoveryPoint = points.find((point) =>
      Number(point.chapter) > fromChapter
      && point.sourceStatus !== "planned"
      && point.derivedFrom === "settled-narrative-snapshot",
    );
    const impactedWrittenPoints = points.filter((point) =>
      point.sourceStatus !== "planned"
      && Number(point.chapter) >= fromChapter
      && (!recoveryPoint || Number(point.chapter) < Number(recoveryPoint.chapter)),
    );
    return {
      reason: "source_changed",
      changedFiles: changedFiles.filter((changedFile) => directlyChangedPoints.some((point) => (point.sourceFiles ?? []).some((sourceFile) => normalizePath(sourceFile) === changedFile))),
      fromChapter,
      toChapter: impactedWrittenPoints.length ? Number(impactedWrittenPoints.at(-1)?.chapter) : fromChapter,
      affectedWrittenChapters: impactedWrittenPoints.length,
      recoveryChapter: recoveryPoint ? Number(recoveryPoint.chapter) : null,
    };
  }

  if (timeline.sourceKnowledgeVersion !== data.knowledge.version) {
    return {
      reason: "knowledge_changed",
      changedFiles,
      fromChapter: null,
      toChapter: null,
      affectedWrittenChapters: 0,
      recoveryChapter: null,
    };
  }

  return {
    reason: "timeline_shape_changed",
    changedFiles: [],
    fromChapter: null,
    toChapter: null,
    affectedWrittenChapters: 0,
    recoveryChapter: null,
  };
}

export function TimelineStaleImpactNotice({ data }: { data: ProjectDashboard }) {
  const { t } = useUiLanguage();
  const impact = inferStaleImpact(data);
  if (!impact) return null;

  const range = impact.fromChapter && impact.toChapter
    ? impact.fromChapter === impact.toChapter
      ? t(`Chương ${impact.fromChapter}`, `Chapter ${impact.fromChapter}`)
      : t(`Chương ${impact.fromChapter} → ${impact.toChapter}`, `Chapters ${impact.fromChapter} → ${impact.toChapter}`)
    : null;

  return (
    <section className="border border-amber-400/25 bg-amber-400/[.045] px-4 py-4" aria-label={t("Phạm vi dòng thời gian cần đồng bộ", "Timeline synchronization impact")}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-amber-400/25 bg-amber-400/[.07] text-amber-200"><TriangleAlert className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[.12em] text-amber-200">{t("Ảnh hưởng phụ thuộc của dòng thời gian", "Timeline dependency impact")}</div>
          {impact.reason === "source_changed" ? (
            <>
              <h3 className="mt-1 text-sm font-semibold text-foreground">{range ? t(`${range} cần làm mới bản chiếu`, `${range} needs projection refresh`) : t("Bản chiếu cần làm mới", "Projections need refresh")}</h3>
              <p className="mt-1 max-w-4xl text-xs leading-5 text-muted-foreground">
                {t(`NovelOS phát hiện nguồn từng tạo mốc dòng thời gian từ Chương ${impact.fromChapter} đã thay đổi. Theo quy tắc dựng lại hiện tại, ${impact.affectedWrittenChapters} bản chiếu chương có thể bị ảnh hưởng trước khi gặp ranh giới bản chuẩn tiếp theo.`, `NovelOS detected that source behind the timeline point at Chapter ${impact.fromChapter} changed. Under the current rebuild semantics, ${impact.affectedWrittenChapters} written chapter projection(s) may be affected before the next authority boundary.`)}
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <ImpactDatum icon={<GitCommitHorizontal className="h-3.5 w-3.5" />} label={t("Phạm vi suy ra", "Inferred range")} value={range ?? "—"} />
                <ImpactDatum icon={<ShieldCheck className="h-3.5 w-3.5" />} label={t("Ranh giới bản chuẩn", "Authority boundary")} value={impact.recoveryChapter ? t(`Ảnh chụp đã chốt · Chương ${impact.recoveryChapter}`, `Settled snapshot · Chapter ${impact.recoveryChapter}`) : t("Chưa thấy ảnh chụp chặn lan truyền", "No snapshot boundary detected")} />
              </div>
              {impact.changedFiles.length ? (
                <div className="mt-3 border-t border-amber-400/10 pt-3">
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[.1em] text-muted-foreground"><FileWarning className="h-3.5 w-3.5" />{t("Nguồn thay đổi khớp với dữ liệu nguồn gốc", "Changed source matched to provenance")}</div>
                  <div className="mt-1 grid gap-1 font-mono text-[11px] text-amber-100/70">{impact.changedFiles.slice(0, 3).map((file) => <span key={file} className="truncate">{file}</span>)}</div>
                </div>
              ) : null}
            </>
          ) : impact.reason === "knowledge_changed" ? (
            <>
              <h3 className="mt-1 text-sm font-semibold text-foreground">{t("Phiên bản tri thức đã đổi; chưa đủ bằng chứng để xác định chương bắt đầu lỗi thời", "Knowledge version changed; there is not enough evidence to assign a stale starting chapter")}</h3>
              <p className="mt-1 max-w-4xl text-xs leading-5 text-muted-foreground">{t("Dòng thời gian được tạo từ phiên bản tri thức cũ. Danh mục tệp đã đổi hiện tại không khớp trực tiếp với các tệp nguồn của mốc dòng thời gian, nên giao diện không tự suy đoán một phạm vi ảnh hưởng phía sau. Hãy đồng bộ để bộ máy tính lại từ nguồn hiện hành.", "The timeline was built from an older knowledge version. The current changed-files manifest does not directly match timeline-point sourceFiles, so the UI does not invent a downstream range. Sync to let the engine recompute from current source.")}</p>
            </>
          ) : (
            <>
              <h3 className="mt-1 text-sm font-semibold text-foreground">{t("Liên kết giữa kế hoạch chương và dàn ý không còn khớp dòng thời gian", "Chapter plan / outline linkage no longer matches the timeline")}</h3>
              <p className="mt-1 max-w-4xl text-xs leading-5 text-muted-foreground">{t("Phiên bản tri thức vẫn khớp nhưng cấu trúc danh sách chương đã khác bản chiếu được lưu. Đây là trạng thái cấu trúc đã cũ; chưa có bằng chứng để quy nguyên nhân cho một chương bản thảo cụ thể.", "The knowledge version still matches, but the chapter-list shape differs from the stored projection. This is a structural stale state; there is no evidence to blame a specific manuscript chapter.")}</p>
            </>
          )}
          <p className="mt-3 text-[11px] leading-4 text-muted-foreground/75">{t("Phạm vi trên được chẩn đoán từ các tệp tri thức đã đổi, nguồn gốc dòng thời gian và ảnh chụp đã chốt hiện có; đây không phải đồ thị phụ thuộc được lưu riêng.", "The range above is inferred from knowledge changed-files, timeline provenance, and settled snapshots; it is not a separately persisted dependency graph.")}</p>
        </div>
      </div>
    </section>
  );
}

function ImpactDatum({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="border border-border bg-background/60 px-3 py-2.5"><div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[.1em] text-muted-foreground">{icon}{label}</div><div className="mt-1 text-xs font-medium text-foreground">{value}</div></div>;
}
