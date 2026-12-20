import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronLeft, ChevronRight, FileText, Loader2, MoreHorizontal, Pencil, Plus, Save, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { storyPublicationApi } from "@/modules/publishing/api/story-publication.api";
import { buildNewCloudRecord } from "@/modules/cloud-workspace/domain/cloud-record-create.mjs";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";
import { cloudWorkspaceQueryKeys } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

type ChapterFilter = "all" | "published" | "raw" | "edit" | "unnumbered";

type ChapterRow = {
  documentId: string;
  title: string;
  chapterNumber: number | null;
  rawVersionId: string | null;
  editVersionId: string | null;
  activePublicVersionId: string | null;
};

const inputClass = "min-h-11 rounded-md border border-input bg-background/50 px-2.5 py-2 text-sm text-foreground disabled:opacity-60";

/** Manuscript chapter list: paged by chapter number, with add and rename. */
export function CloudChapterListManager({ projectId, userId, onOpenChapter }: { projectId: string; userId: string | null; onOpenChapter: (documentId: string) => void }) {
  const { t } = useUiLanguage();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  // Newest chapter first by default; the server orders and pages the rows.
  const [sort, setSort] = useState<"desc" | "asc">("desc");
  const [editing, setEditing] = useState<{ documentId: string; title: string; chapterNumber: string } | null>(null);
  const [adding, setAdding] = useState<{ title: string; chapterNumber: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [actionChapter, setActionChapter] = useState<ChapterRow | null>(null);
  const [filter, setFilter] = useState<ChapterFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  useEffect(() => {
    if (!actionChapter) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActionChapter(null);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [actionChapter]);
  useEffect(() => { setPage(1); setSort("desc"); setEditing(null); setAdding(null); setError(""); setSearch(""); setFilter("all"); }, [projectId]);

  const chapters = useQuery({
    queryKey: ["cloud-chapter-owners", projectId, page, sort],
    queryFn: () => storyPublicationApi.listCloudChapters(projectId, page, sort),
  });
  const result = chapters.data;
  const pageCount = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? 30)));
  const needle = search.trim().toLocaleLowerCase("vi");
  const searching = needle.length > 0;
  const filtering = filter !== "all";
  // Search/filter scan every page, not just the visible one.
  const browsingAll = searching || filtering;
  const searchQuery = useQuery({
    queryKey: ["cloud-chapter-owners", projectId, "search-all", sort],
    enabled: browsingAll || filterOpen,
    staleTime: 30_000,
    queryFn: async () => {
      const first = await storyPublicationApi.listCloudChapters(projectId, 1, sort);
      const pages = Math.min(50, Math.max(1, Math.ceil(first.total / (first.pageSize || 30))));
      const rest = await Promise.all(
        Array.from({ length: pages - 1 }, (_, index) =>
          storyPublicationApi.listCloudChapters(projectId, index + 2, sort)),
      );
      return [first, ...rest].flatMap((entry) => entry.chapters);
    },
  });
  const matchesFilter = (chapter: ChapterRow) =>
    filter === "all" ? true
    : filter === "published" ? Boolean(chapter.activePublicVersionId)
    : filter === "raw" ? Boolean(chapter.rawVersionId)
    : filter === "edit" ? Boolean(chapter.editVersionId)
    : chapter.chapterNumber === null;
  const visibleChapters = useMemo(() => {
    if (!browsingAll) return result?.chapters ?? [];
    return (searchQuery.data ?? []).filter((chapter) =>
      matchesFilter(chapter) &&
      (!searching || chapter.title.toLocaleLowerCase("vi").includes(needle)
        || (chapter.chapterNumber !== null && String(chapter.chapterNumber).includes(needle))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browsingAll, searching, filter, result?.chapters, searchQuery.data, needle]);
  const loadedNumbers = (result?.chapters ?? []).map((chapter) => chapter.chapterNumber ?? 0);
  // On the newest-first first page the top row is the latest chapter.
  const suggestedNumber = sort === "desc" && page === 1 && loadedNumbers.length
    ? Math.max(...loadedNumbers) + 1
    : (result?.total ?? 0) + 1;

  function errorText(cause: unknown) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (message.includes("CHAPTER_NUMBER_TAKEN")) {
      return t("Số chương này đã có chương khác dùng.", "Another chapter already uses this number.");
    }
    return message || t("Thao tác thất bại.", "The operation failed.");
  }

  function parseNumber(value: string) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : null;
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["cloud-chapter-owners", projectId] });
    void queryClient.invalidateQueries({ queryKey: cloudWorkspaceQueryKeys.recordPages(userId ?? "signed-out", projectId) });
  }

  async function saveTitle() {
    if (!editing) return;
    const title = editing.title.trim();
    const chapterNumber = parseNumber(editing.chapterNumber);
    if (!title || chapterNumber === null) {
      setError(t("Cần tiêu đề và số chương hợp lệ.", "A title and a valid chapter number are required."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await storyPublicationApi.updateChapterTitle(projectId, editing.documentId, { title, chapterNumber });
      setEditing(null);
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function addChapter() {
    if (!adding) return;
    const title = adding.title.trim();
    const chapterNumber = parseNumber(adding.chapterNumber);
    if (!title || chapterNumber === null) {
      setError(t("Cần tiêu đề và số chương hợp lệ.", "A title and a valid chapter number are required."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      // Same author draft path as the chapter editor's "New record"; the
      // explicit number is then stored on the owner so ordering and AI
      // lookups by chapter number find it.
      const record = await buildNewCloudRecord("editor", title, "");
      const saved = await cloudWorkspaceService.saveRecord(projectId, record);
      await storyPublicationApi.updateChapterTitle(projectId, saved.persisted.cloudId, { title, chapterNumber });
      setAdding(null);
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-md border border-border bg-card" aria-label={t("Danh sách chương", "Chapter list")}>
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-t-md border-b border-border px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{t("Danh sách chương", "Chapter list")}</h3>
          <details className="relative">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-md px-2 text-xs text-muted-foreground hover:text-foreground">
              {t("Về danh sách chương", "About this list")}
            </summary>
            <p className="absolute left-0 top-full z-20 mt-1 w-[min(80vw,20rem)] rounded-md border border-border bg-popover p-3 text-xs leading-5 text-muted-foreground shadow-[var(--shadow-panel)]">
              {t("Các chương bản thảo theo số chương. Đổi tiêu đề không thay đổi nội dung hay phiên bản.", "Manuscript chapters by number. Renaming does not change content or versions.")}
            </p>
          </details>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs tabular-nums text-muted-foreground">{browsingAll ? visibleChapters.length : result?.total ?? 0} {t("chương", "chapters")}</span>
          <button type="button" disabled={chapters.isFetching}
            onClick={() => { setSort(sort === "desc" ? "asc" : "desc"); setPage(1); setEditing(null); }}
            aria-label={sort === "desc" ? t("Đổi sang chương 1 trên cùng", "Show chapter 1 first") : t("Đổi sang chương mới nhất trên cùng", "Show newest chapter first")}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs text-muted-foreground hover:bg-secondary disabled:opacity-40">
            {sort === "desc" ? <ArrowDownWideNarrow className="h-3.5 w-3.5" /> : <ArrowUpNarrowWide className="h-3.5 w-3.5" />}
            {sort === "desc" ? t("Mới nhất trên cùng", "Newest first") : t("Chương 1 trên cùng", "Chapter 1 first")}
          </button>
          <button type="button" disabled={busy || Boolean(adding)}
            onClick={() => { setError(""); setAdding({ title: "", chapterNumber: String(suggestedNumber) }); }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-jade/30 bg-jade/10 px-3 text-xs font-medium text-jade hover:bg-jade/15 disabled:opacity-40">
            <Plus className="h-3.5 w-3.5" />{t("Thêm chương", "Add chapter")}
          </button>
        </div>
      </header>

      <div className="sticky top-16 z-30 flex items-center gap-2 border-b border-border bg-card px-3 py-2 sm:px-4">
        <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={search}
          onChange={(event) => { setSearch(event.target.value); setEditing(null); }}
          aria-label={t("Tìm chương", "Search chapters")}
          placeholder={t("Tìm số hoặc tên chương trong toàn bộ danh sách…", "Search every chapter by number or title…")}
          className="min-h-11 w-full rounded-md border border-input bg-background/50 py-2 pl-9 pr-11 text-sm text-foreground outline-none focus:border-jade"
        />
        {search ? (
          <button type="button" aria-label={t("Xóa tìm kiếm", "Clear search")} onClick={() => setSearch("")}
            className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        ) : null}
        </div>
        <SecondaryInfoButton label={t("Bộ lọc", "Filters")}
          badge={filtering ? t("1 đang bật", "1 on") : undefined}
          onClick={() => setFilterOpen(true)} />
      </div>

      {error ? <p role="alert" className="border-b border-border bg-destructive/5 px-4 py-2 text-xs text-destructive">{error}</p> : null}

      {adding ? (
        <form className="flex flex-wrap items-end gap-2 border-b border-border bg-background/40 px-4 py-3"
          onSubmit={(event) => { event.preventDefault(); void addChapter(); }}>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t("Số chương", "Number")}
            <input type="number" min={1} value={adding.chapterNumber} disabled={busy} required
              onChange={(event) => setAdding({ ...adding, chapterNumber: event.target.value })}
              className={`${inputClass} w-24`} />
          </label>
          <label className="grid min-w-[14rem] flex-1 gap-1 text-xs text-muted-foreground">
            {t("Tiêu đề", "Title")}
            <input value={adding.title} maxLength={500} disabled={busy} required autoFocus
              onChange={(event) => setAdding({ ...adding, title: event.target.value })}
              className={inputClass} />
          </label>
          <button type="submit" disabled={busy || !adding.title.trim()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-jade/30 bg-jade/10 px-3 text-xs font-medium text-jade disabled:opacity-40">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}{t("Tạo chương", "Create chapter")}
          </button>
          <button type="button" disabled={busy} onClick={() => setAdding(null)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border px-3 text-xs text-muted-foreground hover:bg-secondary">
            <X className="h-3.5 w-3.5" />{t("Hủy", "Cancel")}
          </button>
        </form>
      ) : null}

      {(browsingAll ? searchQuery.isPending : chapters.isPending) ? (
        <div role="status" className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />{browsingAll ? t("Đang tìm trong toàn bộ chương…", "Searching every chapter…") : t("Đang tải danh sách chương…", "Loading chapters…")}
        </div>
      ) : (browsingAll ? searchQuery.isError : chapters.isError) ? (
        <p role="alert" className="px-4 py-6 text-sm text-destructive">{errorText(browsingAll ? searchQuery.error : chapters.error)}</p>
      ) : visibleChapters.length ? (
        <ol className="divide-y divide-border">
          {visibleChapters.map((chapter: ChapterRow) => {
            const isEditing = editing?.documentId === chapter.documentId;
            return (
              <li key={chapter.documentId} className="flex min-h-14 items-center gap-2 px-3 py-1.5 sm:gap-3 sm:px-4 sm:py-2.5">
                <FileText className="h-4 w-4 shrink-0 text-jade" />
                {isEditing ? (
                  <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                    onSubmit={(event) => { event.preventDefault(); void saveTitle(); }}>
                    <input type="number" min={1} value={editing.chapterNumber} disabled={busy}
                      aria-label={t("Số chương", "Number")}
                      onChange={(event) => setEditing({ ...editing, chapterNumber: event.target.value })}
                      className={`${inputClass} w-20`} />
                    <input value={editing.title} maxLength={500} disabled={busy} autoFocus
                      aria-label={t("Tiêu đề", "Title")}
                      onChange={(event) => setEditing({ ...editing, title: event.target.value })}
                      className={`${inputClass} min-w-[12rem] flex-1`} />
                    <button type="submit" disabled={busy || !editing.title.trim()} aria-label={t("Lưu tiêu đề", "Save title")}
                      className="inline-flex min-h-11 items-center gap-1 rounded-md border border-jade/30 bg-jade/10 px-2.5 text-xs text-jade disabled:opacity-40">
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}{t("Lưu", "Save")}
                    </button>
                    <button type="button" disabled={busy} onClick={() => setEditing(null)} aria-label={t("Hủy sửa", "Cancel edit")}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-border px-2 text-xs text-muted-foreground hover:bg-secondary">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="w-14 shrink-0 text-xs tabular-nums text-muted-foreground">
                      {chapter.chapterNumber !== null ? `#${chapter.chapterNumber}` : "—"}
                    </span>
                    <button type="button" disabled={busy}
                      onClick={() => onOpenChapter(chapter.documentId)}
                      className="min-h-11 min-w-0 flex-1 text-left disabled:cursor-wait"
                      aria-label={t(`Mở trình soạn thảo Chương ${chapter.chapterNumber ?? ""}: ${chapter.title}`, `Open editor for Chapter ${chapter.chapterNumber ?? ""}: ${chapter.title}`)}>
                      <span className="block truncate text-sm font-medium text-foreground hover:text-jade">{chapter.title}</span>
                      <span className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                        {chapter.rawVersionId ? <span className="hidden rounded border border-border px-1.5 sm:inline">{t("Bản thô", "Raw draft")}</span> : null}
                        {chapter.editVersionId ? <span className="hidden rounded border border-border px-1.5 sm:inline">{t("Bản đang sửa", "Edit in progress")}</span> : null}
                        {chapter.activePublicVersionId ? <span className="rounded border border-jade/30 px-1.5 text-jade">{t("Đã phát hành", "Published")}</span> : null}
                      </span>
                    </button>
                    <button type="button" disabled={busy}
                      onClick={() => setActionChapter(chapter)}
                      aria-haspopup="dialog"
                      aria-label={t(`Hành động cho ${chapter.title}`, `Actions for ${chapter.title}`)}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-border text-muted-foreground hover:bg-secondary disabled:opacity-40">
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="px-4 py-7 text-sm text-muted-foreground">
          {browsingAll
            ? t("Không có chương nào khớp tìm kiếm / bộ lọc hiện tại.", "No chapter matches the current search / filters.")
            : t("Chưa có chương nào. Thêm chương để bắt đầu.", "No chapters yet. Add a chapter to start.")}
        </p>
      )}

      <footer className="flex items-center justify-between rounded-b-md border-t border-border px-3 py-1.5 text-xs text-muted-foreground sm:px-4 sm:py-2.5">
        <span className="tabular-nums">{browsingAll
          ? t(`${visibleChapters.length} chương khớp tìm kiếm / lọc`, `${visibleChapters.length} matching chapters`)
          : t(`Trang ${page}/${pageCount}`, `Page ${page}/${pageCount}`)}</span>
        <div className={`flex gap-2 ${browsingAll ? "invisible" : ""}`}>
          <button type="button" disabled={browsingAll || page <= 1 || chapters.isFetching} onClick={() => setPage(page - 1)}
            className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border px-2.5 hover:bg-secondary disabled:opacity-40">
            <ChevronLeft className="h-3.5 w-3.5" />{t("Trước", "Previous")}
          </button>
          <button type="button" disabled={browsingAll || page >= pageCount || chapters.isFetching} onClick={() => setPage(page + 1)}
            className="inline-flex min-h-11 items-center gap-1 rounded-md border border-border px-2.5 hover:bg-secondary disabled:opacity-40">
            {t("Sau", "Next")}<ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>
      <SecondaryInfoDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        title={t("Bộ lọc chương", "Chapter filters")}
        description={t("Lọc trên toàn bộ danh sách chương, không chỉ trang đang xem. Tìm kiếm vẫn dính trên danh sách.", "Filters scan the whole chapter list, not just this page. Search stays pinned above the list.")}>
        <div className="grid gap-2">
          {([
            ["all", t("Tất cả chương", "All chapters")],
            ["published", t("Đã phát hành", "Published")],
            ["raw", t("Có bản thô", "Has raw draft")],
            ["edit", t("Đang sửa", "Edit in progress")],
            ["unnumbered", t("Chưa có số chương", "No chapter number")],
          ] as [ChapterFilter, string][]).map(([value, label]) => {
            const count = searchQuery.data
              ? searchQuery.data.filter((chapter) => value === "all" ? true
                : value === "published" ? Boolean(chapter.activePublicVersionId)
                : value === "raw" ? Boolean(chapter.rawVersionId)
                : value === "edit" ? Boolean(chapter.editVersionId)
                : chapter.chapterNumber === null).length
              : null;
            return (
              <button key={value} type="button" aria-pressed={filter === value}
                onClick={() => { setFilter(value); setEditing(null); }}
                className={`flex min-h-11 items-center justify-between gap-3 rounded-md border px-3 text-left text-sm ${filter === value ? "border-jade/50 bg-jade/10 font-semibold text-jade" : "border-border text-foreground hover:bg-secondary/60"}`}>
                <span>{label}</span>
                <span className="tabular-nums text-muted-foreground">{count ?? "…"}</span>
              </button>
            );
          })}
          {filtering ? (
            <button type="button" onClick={() => setFilter("all")}
              className="mt-2 inline-flex min-h-11 items-center justify-center rounded-md border border-border px-3 text-sm font-medium text-foreground hover:bg-secondary/60">
              {t("Xóa bộ lọc", "Clear filters")}
            </button>
          ) : null}
        </div>
      </SecondaryInfoDrawer>
      {actionChapter ? (
        <div className="fixed inset-0 z-[82]">
          <button
            type="button"
            aria-label={t("Đóng hành động chương", "Close chapter actions")}
            onClick={() => setActionChapter(null)}
            className="absolute inset-0 bg-black/70"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t("Hành động chương", "Chapter actions")}
            className="xianxia-sidebar absolute inset-x-0 bottom-0 rounded-t-xl border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:w-[min(92vw,24rem)] sm:rounded-none sm:border-l sm:border-t-0"
          >
            <header className="mb-3 flex items-start justify-between gap-3 border-b border-border pb-3">
              <div className="min-w-0">
                <div className="text-[11px] text-muted-foreground">
                  {actionChapter.chapterNumber !== null ? `${t("Chương", "Chapter")} ${actionChapter.chapterNumber}` : t("Chưa có số chương", "No chapter number")}
                </div>
                <h4 className="mt-0.5 truncate text-sm font-semibold text-foreground">{actionChapter.title}</h4>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                  {actionChapter.rawVersionId ? <span className="rounded border border-border px-1.5">{t("Bản thô", "Raw draft")}</span> : null}
                  {actionChapter.editVersionId ? <span className="rounded border border-border px-1.5">{t("Bản đang sửa", "Edit in progress")}</span> : null}
                  {actionChapter.activePublicVersionId ? <span className="rounded border border-jade/30 px-1.5 text-jade">{t("Đã phát hành", "Published")}</span> : null}
                </div>
              </div>
              <button type="button" onClick={() => setActionChapter(null)} aria-label={t("Đóng", "Close")} className="grid h-11 w-11 shrink-0 place-items-center rounded border border-border text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="grid gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setEditing({
                    documentId: actionChapter.documentId,
                    title: actionChapter.title,
                    chapterNumber: actionChapter.chapterNumber !== null ? String(actionChapter.chapterNumber) : "",
                  });
                  setActionChapter(null);
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-foreground hover:bg-secondary disabled:opacity-40"
              >
                <Pencil className="h-4 w-4" />
                {t("Sửa tiêu đề và số chương", "Edit title and chapter number")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const documentId = actionChapter.documentId;
                  setActionChapter(null);
                  onOpenChapter(documentId);
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-foreground hover:bg-secondary disabled:opacity-40"
              >
                <FileText className="h-4 w-4" />
                {t("Mở trình soạn thảo", "Open editor")}
              </button>
            </div>
          </aside>
        </div>
      ) : null}
    </section>
  );
}
