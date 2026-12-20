import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { storyPublicationApi } from "@/modules/publishing/api/story-publication.api";
import { CloudChapterLifecyclePanel } from "@/modules/publishing/presentation/components/CloudChapterLifecyclePanel";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function CloudChapterContentManager({
  projectId,
}: {
  projectId: string;
}) {
  const { t } = useUiLanguage();
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasUnsavedEdit, setHasUnsavedEdit] = useState(false);
  useEffect(() => {
    setPage(1);
    setSelectedId(null);
  }, [projectId]);
  const chapters = useQuery({
    queryKey: ["cloud-chapter-owners", projectId, page],
    queryFn: () => storyPublicationApi.listCloudChapters(projectId, page),
  });
  const result = chapters.data;
  const pageCount = Math.max(
    1,
    Math.ceil((result?.total ?? 0) / (result?.pageSize ?? 30)),
  );

  return (
    <section className="xianxia-panel p-4 sm:p-5">
      <div className="editorial-section-label">
        {t("Phiên bản từng chương", "Chapter versions")}
      </div>
      <h3 className="mt-2 text-base font-semibold text-foreground">
        {t("Bản thô → Bản đang sửa → Bản độc giả", "Raw draft → Edit → Reader version")}
      </h3>
      <p className="mt-2 text-sm text-muted-foreground">
        {t(
          "Chọn một chương để xem bản thô, tạo và lưu bản đang sửa, rồi phát hành bản độc giả. Chương AI mới viết cũng hiện ở đây, kể cả khi chưa đồng bộ về máy.",
          "Select a chapter to inspect its raw draft, create and save an edit, then publish the reader version. New AI chapters appear here even before local sync.",
        )}
      </p>
      {chapters.isPending && (
        <p className="mt-3 text-sm text-muted-foreground">
          {t("Đang tải chương…", "Loading chapters…")}
        </p>
      )}
      {chapters.error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {t(
            "Không đọc được danh sách chương. Hãy thử tải lại trang.",
            "Could not load the chapter list. Please reload the page.",
          )}
        </p>
      )}
      <div className="mt-4 grid gap-2">
        {result?.chapters.map((chapter) => (
          <button
            key={chapter.documentId}
            type="button"
            onClick={() => {
              if (
                chapter.documentId !== selectedId &&
                hasUnsavedEdit &&
                !window.confirm(
                  t(
                    "Bỏ phần đang sửa chưa lưu và chuyển chương?",
                    "Discard unsaved edits and switch chapters?",
                  ),
                )
              )
                return;
              setSelectedId(chapter.documentId);
            }}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm ${selectedId === chapter.documentId ? "border-jade bg-jade/10" : "border-border hover:border-jade/40"}`}
          >
            <span>
              {chapter.chapterNumber
                ? `${t("Chương", "Chapter")} ${chapter.chapterNumber} · `
                : ""}
              {chapter.title}
            </span>
            <span className="text-xs text-muted-foreground">
              {chapter.activePublicVersionId
                ? t("Đã có bản độc giả", "Reader version live")
                : chapter.editVersionId
                  ? t("Đang sửa", "Being edited")
                  : chapter.rawVersionId
                    ? t("Mới có bản thô", "Raw draft only")
                    : t("Chưa có nội dung", "No content yet")}
            </span>
          </button>
        ))}
        {result && result.chapters.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {t("Chưa có chương nào.", "No chapters yet.")}
          </p>
        )}
      </div>
      {pageCount > 1 && (
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((value) => value - 1)}
            className="rounded border border-border px-2 py-1 disabled:opacity-40"
          >
            {t("Trước", "Previous")}
          </button>
          <span>
            {page}/{pageCount}
          </span>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => setPage((value) => value + 1)}
            className="rounded border border-border px-2 py-1 disabled:opacity-40"
          >
            {t("Sau", "Next")}
          </button>
        </div>
      )}
      {selectedId && (
        <CloudChapterLifecyclePanel
          projectId={projectId}
          documentId={selectedId}
          canManage
          disabled={false}
          onUnsavedChange={setHasUnsavedEdit}
        />
      )}
    </section>
  );
}
