import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { CloudUpload, EyeOff, Loader2 } from "lucide-react";
import { storyPublicationApi } from "@/modules/publishing/api/story-publication.api";
import type { ApprovedChapterPage } from "@/modules/publishing/api/story-publication.api";
import { storyPublicationService } from "@/modules/publishing/services/story-publication.service";
import { approvedChapterPageQuery, storyPublicationQueryKeys } from "@/modules/publishing/queries/story-publication.queries";
import type { PublishedChapterSummary } from "@/modules/publishing/domain/public-story-publication.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type ApprovedItem = ApprovedChapterPage["chapters"][number];

/**
 * PERF-02: Cloud publishing is NOT a full-workspace reader.
 * Rendering/paging only requests 30 approved pointers (without Markdown).
 * The authoritative RPC checks each selected version when publishing.
 */
export function CloudApprovedPublicationManager({
  projectId, isPublic, publishedChapters,
}: {
  projectId: string;
  isPublic: boolean;
  publishedChapters: PublishedChapterSummary[];
}) {
  const { t } = useUiLanguage();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<"all" | number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => { setPage(1); setError(""); setNotice(""); }, [projectId]);

  const query = useQuery(approvedChapterPageQuery(projectId, page));
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / (query.data?.pageSize ?? 30)));
  useEffect(() => {
    if (!query.isPending && page > pageCount) setPage(pageCount);
  }, [page, pageCount, query.isPending]);
  const publishedSet = useMemo(
    () => new Set(publishedChapters.map((chapter) => chapter.number)),
    [publishedChapters],
  );
  const current = query.data?.chapters ?? [];
  const unpublished = current.filter((chapter) => !publishedSet.has(chapter.number));

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: storyPublicationQueryKeys.settings(projectId) }),
      queryClient.invalidateQueries({ queryKey: ["public-stories"] }),
    ]);
  };

  const publish = async (chapter: ApprovedItem) => {
    if (!isPublic || busy !== null) return;
    setBusy(chapter.number);
    setError("");
    setNotice("");
    try {
      await storyPublicationService.publishChapters(projectId, {
        chapters: [{
          documentId: chapter.documentId,
          approvedVersionId: chapter.approvedVersionId,
          number: chapter.number,
          title: chapter.title,
          content: "", // Ignored by the validated Cloud-version publication RPC.
        }],
      });
      await refresh();
      setNotice(t("Chương đã được công khai từ phiên bản được chọn.", "Chapter published from its selected version."));
    } catch (cause) {
      setError(t("Chưa công khai được chương này. Hãy thử lại sau.", "Could not publish this chapter. Please try again."));
    } finally {
      setBusy(null);
    }
  };

  const unpublish = async (number: number) => {
    if (busy !== null) return;
    setBusy(number);
    setError("");
    setNotice("");
    try {
      await storyPublicationService.unpublishChapter(projectId, number);
      await refresh();
      setNotice(t("Đã ẩn chương khỏi trang đọc.", "Chapter hidden from the reader."));
    } catch (cause) {
      setError(t("Chưa ẩn được chương này. Hãy thử lại sau.", "Could not hide this chapter. Please try again."));
    } finally {
      setBusy(null);
    }
  };

  const publishAllApproved = async () => {
    if (!isPublic || busy !== null || total === 0) return;
    if (!window.confirm(t(
      "Công khai mọi chương đã duyệt? Chỉ các phiên bản được server xác minh mới được phát hành. Thao tác này có thể mất thời gian.",
      "Publish all approved chapters? Only server-validated versions will be published. This may take time.",
    ))) return;
    setBusy("all");
    setError("");
    setNotice("");
    const done = new Set(publishedSet);
    let completed = 0;
    try {
      // Deliberate user action only. Each request is DB-paged and no chapter
      // Markdown is transferred. Avoid materializing the entire catalogue.
      const pages = Math.ceil(total / 30);
      for (let nextPage = 1; nextPage <= pages; nextPage += 1) {
        const data = await storyPublicationApi.listApprovedChapterPage(projectId, nextPage);
        const batch = data.chapters.filter((chapter) => !done.has(chapter.number));
        if (batch.length) {
          await storyPublicationService.publishChapters(projectId, {
            chapters: batch.map((chapter) => ({
              ...chapter, content: "",
            })),
          });
          for (const item of batch) done.add(item.number);
          completed += batch.length;
        }
        setNotice(t(`Đã xử lý ${nextPage}/${pages} trang · ${completed} chương mới.`,
          `Processed ${nextPage}/${pages} pages · ${completed} newly published chapters.`));
      }
      await refresh();
    } catch (cause) {
      setError(t("Chưa công khai được toàn bộ chương đã duyệt", "Could not publish every approved chapter") +
        t(". Những chương thành công trước lỗi vẫn giữ trạng thái công khai.",
          ". Chapters successfully published before the error remain public."));
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="xianxia-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="editorial-section-label">{t("Chương đã duyệt", "Approved chapters")}</div>
          <h3 className="mt-2 text-base font-semibold text-foreground">
            {t("Chọn phiên bản để phát hành", "Choose a version to publish")}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Mỗi trang hiện tối đa 30 chương. Khi phát hành, hệ thống đọc nội dung từ phiên bản anh chọn.",
              "At most 30 chapters per page. On publish, the system reads the version you selected.")}
          </p>
        </div>
        <button type="button" disabled={!isPublic || busy !== null || total === 0 || query.isPending}
          title={!isPublic ? t("Truyện chưa công khai nên chưa phát hành chương được.", "Publish the story before publishing chapters.") : total === 0 ? t("Chưa có chương đã duyệt để công khai.", "No approved chapters to publish yet.") : busy !== null || query.isPending ? t("Đang xử lý, vui lòng chờ.", "Working, please wait.") : undefined}
          onClick={() => void publishAllApproved()}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-jade/30 px-3 text-sm disabled:opacity-40">
          {busy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
          {t("Công khai tất cả đã duyệt", "Publish all approved")} ({total})
        </button>
      </div>

      {!isPublic && <p className="mt-4 text-sm text-muted-foreground">{t("Truyện chưa công khai nên các nút phát hành chương đang khóa. Hãy công khai truyện trước.", "The story is not public yet, so chapter publishing is locked. Publish the story first.")}</p>}
      {query.isPending && <p role="status" className="mt-4 text-sm">{t("Đang tải danh sách chương…", "Loading approved chapters…")}</p>}
      {query.error && <p role="alert" className="mt-4 text-sm text-destructive">{t("Không đọc được danh sách chương đã duyệt.", "Failed to load approved chapters.")}</p>}
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="mt-4 text-sm text-jade">{notice}</p>}
      {query.isSuccess && (
        <div className="mt-4 divide-y divide-border">
          {current.map((chapter) => (
            <div key={chapter.documentId} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{t("Chương", "Chapter")} {chapter.number} · {chapter.title}</p>
                <p className="text-xs text-muted-foreground">{publishedSet.has(chapter.number)
                  ? t("Đã công khai", "Published")
                  : t("Chưa công khai", "Not published")}</p>
              </div>
              <button type="button" disabled={!isPublic || busy !== null}
                title={!isPublic ? t("Truyện chưa công khai nên chưa phát hành chương được.", "Publish the story before publishing chapters.") : busy !== null ? t("Đang xử lý, vui lòng chờ.", "Working, please wait.") : undefined}
                onClick={() => void publish(chapter)}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-jade/30 px-3 text-xs disabled:opacity-40">
                {busy === chapter.number ? <Loader2 className="h-3 w-3 animate-spin" /> : <CloudUpload className="h-3 w-3" />}
                {t("Công khai bản đã duyệt", "Publish approved version")}
              </button>
            </div>
          ))}
          {current.length === 0 && <p className="py-4 text-sm text-muted-foreground">
            {t("Không có chương đã duyệt ở trang này.", "No approved chapters on this page.")}
          </p>}
        </div>
      )}
      {query.isSuccess && pageCount > 1 && (
        <nav aria-label={t("Phân trang chương duyệt", "Approved chapter pagination")} className="mt-4 flex items-center justify-between gap-3 text-xs">
          <span>{t("Trang", "Page")} {page}/{pageCount} · {total} {t("chương", "chapters")}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || busy !== null} onClick={() => setPage(page - 1)}
              className="rounded-md border border-border px-3 py-2 disabled:opacity-40">{t("Trước", "Previous")}</button>
            <button type="button" disabled={page >= pageCount || busy !== null} onClick={() => setPage(page + 1)}
              className="rounded-md border border-border px-3 py-2 disabled:opacity-40">{t("Tiếp", "Next")}</button>
          </div>
        </nav>
      )}
      <div className="mt-6 border-t border-border pt-4">
        <h4 className="text-sm font-semibold">{t("Các chương đang công khai", "Currently published chapters")}</h4>
        <p className="mt-1 text-xs text-muted-foreground">{publishedChapters.length} {t("chương trên trang đọc", "chapters on the reader")}</p>
        <PublishedChapterList chapters={publishedChapters} busy={busy} onUnpublish={(n) => void unpublish(n)} />
      </div>
    </section>
  );
}

function PublishedChapterList({
  chapters, busy, onUnpublish,
}: { chapters: PublishedChapterSummary[]; busy: "all" | number | null; onUnpublish: (number: number) => void }) {
  const { t } = useUiLanguage();
  const [page, setPage] = useState(1);
  const size = 20;
  const totalPages = Math.max(1, Math.ceil(chapters.length / size));
  const visible = chapters.slice((Math.min(page, totalPages) - 1) * size, Math.min(page, totalPages) * size);
  return <div>
    <div className="mt-2 divide-y divide-border">
      {visible.map((chapter) => <div key={chapter.number} className="flex items-center justify-between gap-2 py-2">
        <span className="min-w-0 truncate text-sm">{t("Chương", "Chapter")} {chapter.number} · {chapter.title}</span>
        <button type="button" disabled={busy !== null} onClick={() => onUnpublish(chapter.number)}
          className="inline-flex shrink-0 items-center gap-1 rounded border border-destructive/30 px-2 py-1.5 text-xs text-destructive disabled:opacity-40">
          <EyeOff className="h-3 w-3" />{t("Ẩn", "Unpublish")}
        </button>
      </div>)}
    </div>
    {totalPages > 1 && <div className="mt-3 flex items-center justify-between text-xs">
      <span>{Math.min(page, totalPages)}/{totalPages}</span>
      <div className="flex gap-2">
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}
          className="rounded border border-border px-2 py-1 disabled:opacity-40">{t("Trước", "Previous")}</button>
        <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)}
          className="rounded border border-border px-2 py-1 disabled:opacity-40">{t("Tiếp", "Next")}</button>
      </div>
    </div>}
  </div>;
}
