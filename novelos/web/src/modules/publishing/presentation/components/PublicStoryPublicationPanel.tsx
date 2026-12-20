import {
  ArrowDownAZ,
  ArrowUpAZ,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  EyeOff,
  ImagePlus,
  Loader2,
  RefreshCw,
  Save,
} from "lucide-react";
import type { PublicChapterSnapshot } from "@/modules/publishing/domain/public-story-publication.types";
import { isPublicationFormLoading } from "@/modules/publishing/domain/publication-form-state.mjs";
import { usePublicStoryPublication } from "@/modules/publishing/presentation/hooks/usePublicStoryPublication";
import { PAGE_SIZE_OPTIONS } from "@/shared/domain/paged-list.mjs";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useChapterPublicationManager } from "@/modules/publishing/presentation/hooks/useChapterPublicationManager";
import { CloudChapterContentManager } from "@/modules/publishing/presentation/components/CloudChapterContentManager";
import { CloudApprovedPublicationManager } from "@/modules/publishing/presentation/components/CloudApprovedPublicationManager";
import { useState } from "react";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

export function PublicStoryPublicationPanel({ cloudProjectId, projectName, localProjectId, chapters, cloudPaged = false }: { cloudProjectId?: string | null; projectName: string; localProjectId?: string; chapters?: PublicChapterSnapshot[]; cloudPaged?: boolean }) {
  const { t } = useUiLanguage();
  const publication = usePublicStoryPublication({ projectKey: cloudProjectId ?? "", projectName, localProjectId, chapters: cloudPaged ? [] : chapters });
  const [chaptersOpen, setChaptersOpen] = useState(false);

  if (!cloudProjectId) {
    return <section className="xianxia-panel p-4 sm:p-5"><div className="editorial-section-label">{t("Trang đọc truyện", "Reader site")}</div><h2 className="mt-2 text-lg font-semibold text-foreground">{t("Bản công khai cần một dự án đám mây", "Public snapshot requires a Cloud project")}</h2></section>;
  }

  const isPublic = publication.settings?.isPublic ?? false;
  const loading = isPublicationFormLoading({ settingsPending: publication.settingsQuery.isPending, usesLocalSnapshot: chapters === undefined && Boolean(localProjectId), localSnapshotPending: publication.localSnapshotQuery.isPending });

  return (
    <div className="grid gap-4">
      <section className="xianxia-panel p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="editorial-section-label">{t("Trang đọc truyện · Bản đám mây", "Reader site · Cloud snapshot")}</div>
            <h2 className="mt-2 text-lg font-semibold text-foreground">{isPublic ? t("Thông tin truyện đang công khai", "Published story information") : t("Công khai truyện lần đầu", "First story publication")}</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{t("Thông tin truyện và trạng thái công khai của từng chương được quản lý riêng. Duyệt chương không tự đưa chương lên trang đọc.", "Story metadata and chapter publication are managed separately. Approving a chapter does not automatically put it on the reader.")}</p>
          </div>
          <div className="flex flex-wrap gap-2"><span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1 text-xs text-amber-100">{cloudPaged ? t("Danh sách duyệt phân trang", "Paged approved chapters") : `${publication.chapters.length} ${t("chương đã duyệt", "approved chapters")}`}</span><span className="rounded-full border border-jade/25 bg-jade/10 px-3 py-1 text-xs text-jade">{publication.settings?.publishedChapterCount ?? 0} {t("chương công khai", "published chapters")}</span></div>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2 text-xs" aria-label={t("Checklist công khai", "Publication checklist")}>
          {[
            [t("Tên truyện", "Story name"), Boolean(publication.title.trim())],
            [t("Mô tả ngắn", "Short description"), Boolean(publication.summary.trim())],
            [t("Ảnh bìa", "Cover image"), Boolean(publication.coverUrl.trim())],
            [t("Truyện đã công khai", "Story published"), isPublic],
            [t(`${publication.settings?.publishedChapterCount ?? 0} chương công khai`, `${publication.settings?.publishedChapterCount ?? 0} chapters published`), (publication.settings?.publishedChapterCount ?? 0) > 0],
          ].map(([label, done]) => (
            <li key={String(label)} className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 ${done ? "border-jade/30 bg-jade/10 text-jade" : "border-border text-muted-foreground"}`}>
              {done ? <Check className="h-3.5 w-3.5" /> : <span aria-hidden="true">○</span>}
              {label}
            </li>
          ))}
        </ul>
        <InlineNotice show={Boolean(publication.error || settingsError(publication.settingsQuery.error))} tone="error" visibleClassName="mt-4">{publication.error || settingsError(publication.settingsQuery.error)}</InlineNotice>
        <InlineNotice show={Boolean(publication.notice)} tone="success" visibleClassName="mt-4">{publication.notice}</InlineNotice>
        {loading ? <p role="status" className="mt-3 text-xs text-muted-foreground">{t("Đang tải thông tin phát hành… biểu mẫu tạm khóa cho tới khi tải xong để tránh ghi đè dữ liệu cũ.", "Loading publication info… the form stays locked until loading finishes so stale data cannot overwrite it.")}</p> : publication.busy ? <p role="status" className="mt-3 text-xs text-muted-foreground">{t("Đang lưu… biểu mẫu tạm khóa trong lúc chờ máy chủ xác nhận.", "Saving… the form stays locked while the server confirms.")}</p> : !publication.canPublish ? <p className="mt-3 text-xs text-muted-foreground">{t(`Chưa công khai được: còn thiếu ${[!publication.title.trim() ? "tên truyện" : "", !publication.summary.trim() ? "mô tả ngắn" : "", !publication.coverUrl.trim() ? "ảnh bìa" : ""].filter(Boolean).join(", ")}.`, `Not ready to publish yet: missing ${[!publication.title.trim() ? "story name" : "", !publication.summary.trim() ? "short description" : "", !publication.coverUrl.trim() ? "cover image" : ""].filter(Boolean).join(", ")}.`)}</p> : null}
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_10rem]">
          <div className="grid gap-4">
            <label className="grid gap-1.5"><span className="text-xs font-medium text-foreground">{t("Tên truyện", "Story name")}</span><input value={publication.title} onChange={(event) => publication.setTitle(event.target.value)} maxLength={300} disabled={loading || publication.busy} className="h-10 rounded-md border border-input bg-input px-3 text-sm outline-none focus:border-jade/60" /></label>
            <label className="grid gap-1.5"><span className="text-xs font-medium text-foreground">{t("Mô tả ngắn", "Short description")}</span><textarea value={publication.summary} onChange={(event) => publication.setSummary(event.target.value)} maxLength={1000} rows={3} disabled={loading || publication.busy} className="resize-y rounded-md border border-input bg-input px-3 py-2 text-sm leading-6 outline-none focus:border-jade/60" /><span className="text-right text-[11px] text-muted-foreground">{publication.summary.length}/1000</span></label>
            <details className="rounded-md border border-border bg-background/20 p-3">
              <summary className="cursor-pointer text-sm font-medium text-foreground">
                {t("Nhãn AI trên trang đọc", "AI label on the reader page")}
                {publication.showAiGeneratedLabel ? <span className="ml-2 text-xs text-jade">{t("Đang bật", "On")} · {publication.aiUsagePercent}%</span> : <span className="ml-2 text-xs text-muted-foreground">{t("Đang tắt", "Off")}</span>}
              </summary>
              <div className="mt-3">
            <div>
              <div className="flex items-start justify-between gap-4"><div className="min-w-0"><div className="flex items-center gap-2 text-sm font-medium text-foreground"><Bot className="h-4 w-4 text-muted-foreground" />{t("Hiển thị nhãn AI trên trang đọc", "Show AI tag on reader page")}</div></div><button type="button" role="switch" aria-checked={publication.showAiGeneratedLabel} disabled={loading || publication.busy} onClick={() => void publication.toggleAiGeneratedLabel()} className={`relative mt-0.5 h-6 w-11 shrink-0 overflow-hidden rounded-full border ${publication.showAiGeneratedLabel ? "border-jade/50 bg-jade/70" : "border-border bg-muted/50"}`}><span aria-hidden="true" className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${publication.showAiGeneratedLabel ? "translate-x-5" : "translate-x-0"}`} /></button></div>
              <label className="mt-4 grid gap-1.5 sm:max-w-xs"><span className="text-xs font-medium text-foreground">{t("Tỷ lệ sử dụng AI (%)", "AI usage (%)")}</span>{!publication.showAiGeneratedLabel ? <span className="text-[11px] text-muted-foreground">{t("Bật nhãn AI ở trên mới nhập được tỷ lệ này.", "Turn on the AI label above to enter this percentage.")}</span> : null}<input type="number" min={0} max={100} value={publication.aiUsagePercent} disabled={!publication.showAiGeneratedLabel || loading || publication.busy} onChange={(event) => publication.updateAiUsagePercent(Number(event.target.value))} className="h-10 w-full rounded-md border border-input bg-input px-3 text-sm" /></label>
            </div>
              </div>
            </details>
          </div>
          <div className="grid content-start gap-3"><div className="aspect-[3/4] overflow-hidden rounded-lg border border-border bg-background/30">{publication.coverUrl ? <img src={publication.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-muted-foreground"><ImagePlus className="h-8 w-8" /></div>}</div></div>
        </div>
        <div className="sticky bottom-0 z-20 -mx-4 mt-5 flex flex-wrap items-center gap-2 border-t border-border bg-card/95 px-4 py-3 pr-20 backdrop-blur sm:-mx-5 sm:px-5 sm:pr-5" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}><button type="button" onClick={() => void publication.publish()} disabled={!publication.canPublish || publication.busy || loading} className="xianxia-primary-action inline-flex h-10 items-center gap-2 px-4 text-sm font-semibold disabled:opacity-40">{publication.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : isPublic ? <RefreshCw className="h-4 w-4" /> : <CloudUpload className="h-4 w-4" />}{isPublic ? t("Cập nhật thông tin truyện", "Update story info") : t("Công khai truyện", "Publish story")}</button>{isPublic ? <><button type="button" onClick={() => void publication.saveMetadata()} disabled={!publication.canPublish || publication.busy} className="xianxia-toolbar-control inline-flex h-10 items-center gap-2 px-4 text-sm disabled:opacity-40"><Save className="h-4 w-4" />{t("Lưu thông tin", "Save metadata")}</button><button type="button" onClick={() => void publication.unpublish()} disabled={publication.busy} className="inline-flex h-10 items-center gap-2 rounded-md border border-destructive/30 px-4 text-sm text-destructive"><EyeOff className="h-4 w-4" />{t("Ẩn khỏi trang đọc", "Hide from reader")}</button></> : null}</div>
      </section>
      <section className="xianxia-panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-foreground">{t("Chương công khai", "Published chapters")}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {publication.settings?.publishedChapterCount ?? 0} {t("chương đang công khai", "chapters published")}
            {cloudPaged ? "" : ` · ${publication.chapters.length} ${t("chương đã duyệt", "approved chapters")}`}
            {!isPublic ? ` · ${t("Công khai truyện trước, rồi mới công khai từng chương.", "Publish the story first, then individual chapters.")}` : ""}
          </p>
        </div>
        <SecondaryInfoButton label={t("Chọn chương để công khai", "Choose chapters to publish")} onClick={() => setChaptersOpen(true)} />
      </section>
      <SecondaryInfoDrawer
        open={chaptersOpen}
        onClose={() => setChaptersOpen(false)}
        title={t("Chọn chương để công khai", "Choose chapters to publish")}
        description={t("Được duyệt chưa phải được công khai. Chọn phiên bản và công khai từng chương tại đây.", "Approved is not published. Choose versions and publish chapters here.")}
        wide
      >
        <div className="grid gap-4">
      <CloudChapterContentManager projectId={cloudProjectId} />
      {cloudPaged
        ? <CloudApprovedPublicationManager projectId={cloudProjectId} isPublic={isPublic}
            publishedChapters={publication.settings?.publishedChapters ?? []} />
        : <ChapterPublicationManager publication={publication} isPublic={isPublic} />}
        </div>
      </SecondaryInfoDrawer>
    </div>
  );
}

function ChapterPublicationManager({ publication, isPublic }: { publication: ReturnType<typeof usePublicStoryPublication>; isPublic: boolean }) {
  const { t } = useUiLanguage();
  const manager = useChapterPublicationManager(publication.chapters, publication.settings?.publishedChapters ?? []);
  const { ascending, managerRows, pagination, pageSize, setPage } = manager;

  return (
    <section className="xianxia-panel p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><div className="editorial-section-label">{t("Quản lý chương công khai", "Chapter publication")}</div><h3 className="mt-2 text-base font-semibold text-foreground">{t("Được duyệt ≠ Được công khai", "Approved ≠ Published")}</h3></div><button type="button" onClick={() => void publication.publishAllApproved()} disabled={!isPublic || publication.chapterBusy !== null || publication.unpublishedApprovedChapters.length === 0} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md border border-jade/30 bg-jade/10 px-4 text-sm font-semibold text-jade disabled:opacity-40">{publication.chapterBusy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}{t("Công khai tất cả", "Publish all")} ({publication.unpublishedApprovedChapters.length})</button></div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-border py-3"><button type="button" onClick={manager.toggleOrder} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs">{ascending ? <ArrowUpAZ className="h-3.5 w-3.5" /> : <ArrowDownAZ className="h-3.5 w-3.5" />}{ascending ? t("Chương đầu tiên", "First chapter") : t("Chương mới nhất", "Newest chapter")}</button><div className="flex items-center gap-2 text-xs text-muted-foreground"><span>{publication.settings?.publishedChapterCount ?? 0} {t("công khai", "published")}</span><span>·</span><span>{publication.chapters.length} {t("đã duyệt", "approved")}</span></div><label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground"><span>{t("Mỗi trang", "Per page")}</span><select value={pageSize} onChange={(event) => manager.changePageSize(Number(event.target.value))} className="h-8 rounded-md border border-input bg-background px-2 text-foreground">{PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}</select></label></div>
      <div className="divide-y divide-border">{pagination.items.map((chapter) => {
        const chapterBusy = publication.chapterBusy === chapter.number;
        const approvedSnapshot: PublicChapterSnapshot = {
          number: chapter.number,
          title: chapter.title,
          content: chapter.content,
          excerpt: chapter.excerpt,
          documentId: chapter.documentId,
          approvedVersionId: chapter.approvedVersionId,
        };
        return <div key={chapter.number} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium text-foreground">{chapter.title}</span>{chapter.approved ? <span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-2 py-0.5 text-[11px] text-amber-100">{t("ĐÃ DUYỆT", "APPROVED")}</span> : null}{chapter.published ? <span className="inline-flex items-center gap-1 rounded-full border border-jade/25 bg-jade/10 px-2 py-0.5 text-[11px] text-jade"><Check className="h-3 w-3" />{t("CÔNG KHAI", "PUBLISHED")}</span> : <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">{t("CHƯA CÔNG KHAI", "NOT PUBLISHED")}</span>}</div>
            <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{chapter.excerpt || chapter.content.slice(0, 160)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {chapter.approved ? <button type="button" onClick={() => void publication.publishChapter(approvedSnapshot)} disabled={!isPublic || publication.chapterBusy !== null} title={!isPublic ? t("Công khai truyện trước, rồi mới công khai từng chương được.", "Publish the story first, then individual chapters.") : undefined} className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md border border-jade/30 bg-jade/10 px-3 text-xs text-jade disabled:opacity-40">{chapterBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : chapter.published ? <RefreshCw className="h-3.5 w-3.5" /> : <CloudUpload className="h-3.5 w-3.5" />}{t("Công khai bản đang dùng", "Publish the version in use")}</button> : null}
            {chapter.published ? <button type="button" onClick={() => void publication.unpublishChapter(chapter.number)} disabled={publication.chapterBusy !== null} className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md border border-destructive/30 px-3 text-xs text-destructive disabled:opacity-40"><EyeOff className="h-3.5 w-3.5" />{t("Ẩn chương", "Unpublish")}</button> : null}
          </div>
        </div>;
      })}</div>
      {managerRows.length > 0 ? <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{t("Trang", "Page")} {pagination.page}/{pagination.pageCount} · {managerRows.length} {t("chương", "chapters")}</span><div className="flex gap-1"><button type="button" disabled={pagination.page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="grid h-8 w-8 place-items-center rounded-md border border-border disabled:opacity-35"><ChevronLeft className="h-4 w-4" /></button><button type="button" disabled={pagination.page >= pagination.pageCount} onClick={() => setPage((value) => Math.min(pagination.pageCount, value + 1))} className="grid h-8 w-8 place-items-center rounded-md border border-border disabled:opacity-35"><ChevronRight className="h-4 w-4" /></button></div></div> : null}
    </section>
  );
}

function settingsError(error: unknown) { return error instanceof Error ? error.message : ""; }
