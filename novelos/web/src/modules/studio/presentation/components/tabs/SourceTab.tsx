import { Loader2, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSourceKnowledgeSearch } from "@/modules/studio/presentation/hooks/useSourceKnowledgeSearch";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { humanBytes, sourceCategoryLabel } from "@/modules/studio/presentation/utils/studio-formatters";
import { KnowledgeEditor } from "@/modules/studio/presentation/components/KnowledgeEditor";
import { EmptyState, FilePreviewBlock, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { SecondaryDrawerButton, StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { resourceSearchMatches } from "@/shared/domain/resource-search";

const KNOWLEDGE_FILTERS = [
  { key: "all", label: "Tất cả", labelEn: "All", categories: [] },
  { key: "canon", label: "Tàng Thư Các", labelEn: "Library Pavilion", categories: ["canon"] },
  { key: "character", label: "Nhân vật", labelEn: "Characters", categories: ["character"] },
  { key: "outline", label: "Dàn ý", labelEn: "Outline", categories: ["outline"] },
  { key: "chapter", label: "Chương", labelEn: "Chapters", categories: ["chapter-list", "prose"] },
  { key: "writing", label: "Kỹ thuật viết", labelEn: "Writing craft", categories: ["writing-craft", "writing-genre", "writing-example", "style"] },
  { key: "rules", label: "Quy tắc", labelEn: "Rules", categories: ["governance", "audit-rule", "writing-rule", "writing-anti-pattern", "writing-rubric"] },
] as const;

export function SourceTab({ studio, styleOnly = false, libraryOnly = false, worldOnly = false }: { studio: StudioController; styleOnly?: boolean; libraryOnly?: boolean; worldOnly?: boolean }) {
  const { language, t } = useUiLanguage();
  const { sourceQuery, setSourceQuery, busy, sync, openFile, data } = studio;
  const projectId = data?.project.id ?? "";
  const query = sourceQuery.trim();
  const knowledge = useSourceKnowledgeSearch(projectId, query, styleOnly || libraryOnly || worldOnly);
  const filter = knowledge.filter;
  const setFilter = knowledge.setFilter;
  const [editorOpen, setEditorOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [format, setFormat] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const fileRows = useMemo(() => {
    if (!data) return [];
    return data.source.files
      .filter((row) => !styleOnly || row.path.startsWith("writing-profile/"))
      .filter((row) => !libraryOnly || /^(motifs\/|ideas\/items\/)/iu.test(row.path))
      .filter((row) => !worldOnly || /^(worlds\/|canon\/)/iu.test(row.path))
      .filter((row) => resourceSearchMatches(query, row.path))
      .filter((row) => !category || row.category === category)
      .filter((row) => !format || row.path.split(".").at(-1)?.toLowerCase() === format);
  }, [data, query, styleOnly, libraryOnly, worldOnly, category, format]);
  const categories = useMemo(() => [...new Set(data?.source.files
    .filter((row) => !styleOnly || row.path.startsWith("writing-profile/"))
    .filter((row) => !libraryOnly || /^(motifs\/|ideas\/items\/)/iu.test(row.path))
    .filter((row) => !worldOnly || /^(worlds\/|canon\/)/iu.test(row.path))
    .map((row) => row.category).filter(Boolean) ?? [])].sort(), [data, styleOnly, libraryOnly, worldOnly]);
  const formats = useMemo(() => [...new Set(data?.source.files
    .filter((row) => !styleOnly || row.path.startsWith("writing-profile/"))
    .filter((row) => !libraryOnly || /^(motifs\/|ideas\/items\/)/iu.test(row.path))
    .filter((row) => !worldOnly || /^(worlds\/|canon\/)/iu.test(row.path))
    .map((row) => row.path.split(".").at(-1)?.toLowerCase()).filter(Boolean) ?? [])].sort(), [data, styleOnly, libraryOnly, worldOnly]);
  const pageCount = Math.max(1, Math.ceil(fileRows.length / pageSize));
  const visibleFiles = fileRows.slice((Math.min(page, pageCount) - 1) * pageSize, Math.min(page, pageCount) * pageSize);
  useEffect(() => { setPage(1); }, [query, category, format, styleOnly, libraryOnly, worldOnly]);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);



  if (!data) return null;
  const searchResult = knowledge.result;
  const searching = knowledge.searching;
  const searchError = knowledge.error;
  const knowledgeRows = !styleOnly && !libraryOnly && !worldOnly && query ? (searchResult?.results ?? []) : [];
  const countLabel = worldOnly
    ? `${fileRows.length} ${t("tài nguyên thế giới", "world resources")}`
    : libraryOnly
    ? `${fileRows.length} ${t("tài nguyên", "resources")}`
    : styleOnly
    ? `${fileRows.length} ${t("tệp phong cách", "style files")}`
    : `${searchResult?.fileCount ?? data.source.fileCount} ${t("tệp", "files")} · ${searchResult?.sectionCount ?? data.source.sectionCount} ${t("phân đoạn", "sections")}`;

  function openKnowledgePath(relativePath: string) {
    const sourceRow = data?.source.files.find((row) => row.path === relativePath);
    if (sourceRow) {
      setEditorOpen(true);
      void openFile(sourceRow, "source");
    }
  }

  return (
    <div className="grid gap-4">
      <div>
        <EditorialPageHeader
          compact
          eyebrow={worldOnly ? t("Tài nguyên · Thế giới", "Resources · World") : libraryOnly ? t("Tài nguyên · Motif và ý tưởng", "Resources · Motifs and ideas") : styleOnly ? t("Ngữ cảnh · Dấu ấn giọng văn", "Context · Voice signature") : t("Ngữ cảnh · Tri thức có nguồn", "Context · Source-backed knowledge")}
          title={worldOnly ? t("Thế giới", "World") : libraryOnly ? t("Thư viện", "Library") : styleOnly ? t("Phong cách tác phẩm", "Project style") : t("Nguồn tư liệu", "Source material")}
          description={worldOnly ? t("Duyệt Tàng Thư Các và nguồn thế giới trên máy này; biên niên thế giới nằm ở mục riêng.", "Browse the Library Pavilion and world sources on this machine; the world chronicle has its own section.") : libraryOnly ? t("Duyệt motif và ý tưởng từ nguồn Local hiện tại.", "Browse motifs and ideas from the current Local source.") : styleOnly ? t("Đọc và chỉnh hồ sơ sáng tác trực tiếp từ nguồn, kèm thông tin xuất xứ.", "Read and edit the provenance-backed writing profile directly from source.") : t("Tra cứu nguồn hiện hành theo nội dung, chuyên mục và xuất xứ mà không thay dữ liệu thật bằng bản mẫu.", "Search current source by content, category, and provenance without replacing real data with fixtures.")}
        />
      </div>
      <div>
      <Panel
        title={worldOnly ? t("Nguồn thế giới", "World sources") : libraryOnly ? t("Motif và ý tưởng", "Motifs and ideas") : styleOnly ? t("Nguồn phong cách", "Style sources") : t("Nguồn tư liệu", "Source material")}
        subtitle={countLabel}
        icon={<Search className="h-4 w-4" />}
        actions={
          <div className="flex items-center gap-2">
          <InstructionView title={t("Quy tắc nguồn chuẩn", "Source-of-truth rules")} tooltip={t("Nguồn Markdown là dữ liệu chuẩn; chỉ mục và trạng thái vận hành chỉ là các bản chiếu có thể dựng lại.", "Source Markdown is authoritative; index and runtime are rebuildable projections.")} label={t("Quy tắc nguồn", "Source rules")} tone="info">
            <p>{t("Nguồn hiện hành là dữ liệu chuẩn. Chỉ mục truyện, bản Sẵn sàng và trạng thái truyện là các bản chiếu theo phiên bản; đồng bộ lại để chúng khớp với nguồn hiện hành.", "Current source is authoritative. Story Index, Ready versions, and story state are versioned projections; resync brings them back in line with the current source.")}</p>
          </InstructionView>
          <button type="button" onClick={() => setEditorOpen(true)} className="min-h-11 border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">{t("Mở trình soạn thảo", "Open editor")}</button>
          </div>
        }
      >
        <div className="sticky top-0 z-20 mb-3 flex gap-2 bg-card/95 py-2 backdrop-blur">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
            <input
              value={sourceQuery}
              onChange={(event) => setSourceQuery(event.target.value)}
              placeholder={worldOnly ? t("Tìm nguồn thế giới...", "Find world source...") : libraryOnly ? t("Tìm motif hoặc ý tưởng theo đường dẫn...", "Find motif or idea by path...") : styleOnly ? t("Lọc hồ sơ sáng tác...", "Filter writing-profile...") : t("Tìm trong nội dung: Lôi Chấn Tử, Tam Anh, Mã Viện...", "Search content: Lôi Chấn Tử, Tam Anh, Mã Viện...")}
              className="w-full rounded-md border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50"
            />
          </div>
          <SecondaryDrawerButton label={t("Bộ lọc", "Filters")} activeCount={(category ? 1 : 0) + (format ? 1 : 0) + (filter !== "all" ? 1 : 0)} onClick={() => setFiltersOpen(true)} />
          <button type="button" onClick={() => void sync()} disabled={busy !== null} className="min-h-11 shrink-0 rounded-md border border-slate-700 px-3 text-sm transition-[background-color,border-color,color,opacity] duration-200 hover:bg-slate-800 disabled:opacity-40">{t("Đồng bộ lại", "Resync")}</button>
        </div>
        <StudioSecondaryDrawer open={filtersOpen} title={t("Bộ lọc nguồn", "Source filters")} subtitle={t("Tri thức hiện hành được tra từ Chỉ mục truyện, kèm xuất xứ đến từng tệp và dòng.", "Current knowledge is queried from Story Index with provenance to file and line.")} onClose={() => setFiltersOpen(false)}>
          <div className="grid gap-4">

        {(styleOnly || libraryOnly || worldOnly || !query) && <div className="grid gap-3 text-xs text-muted-foreground">
          <label className="grid gap-1.5">{t("Danh mục", "Category")}
            <select value={category} onChange={(event) => setCategory(event.target.value)}
              className="h-11 rounded border border-border bg-background px-2 text-sm text-foreground">
              <option value="">{t("Tất cả", "All")}</option>
              {categories.map((value) => <option key={value} value={value}>{sourceCategoryLabel(value, language)}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5">{t("Định dạng", "Format")}
            <select value={format} onChange={(event) => setFormat(event.target.value)}
              className="h-11 rounded border border-border bg-background px-2 text-sm text-foreground">
              <option value="">{t("Tất cả", "All")}</option>
              {formats.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          {category || format ? <button type="button" onClick={() => { setCategory(""); setFormat(""); }}
            className="rounded border border-border px-2 py-1.5 text-foreground hover:bg-secondary">
            {t("Xóa bộ lọc", "Clear filters")}
          </button> : null}
        </div>}

        {!styleOnly && !libraryOnly && !worldOnly && (
          <div className="flex flex-wrap items-center gap-1.5">
            {KNOWLEDGE_FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${filter === item.key ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-100" : "border-slate-800 text-slate-500 hover:bg-slate-800/70 hover:text-slate-300"}`}
              >
                {t(item.label, item.labelEn)}
              </button>
            ))}
          </div>
        )}
          </div>
        </StudioSecondaryDrawer>

        <div className="overflow-auto rounded-lg border border-slate-800">
          {!styleOnly && !libraryOnly && !worldOnly && query ? (
            <>
              {searching && <div className="flex items-center gap-2 p-4 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> {t("Đang tìm trong Chỉ mục truyện…", "Searching Story Index…")}</div>}
              {!searching && searchError && <div className="p-4 text-xs text-red-300">{searchError}</div>}
              {!searching && !searchError && knowledgeRows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => openKnowledgePath(row.path)}
                  className="grid w-full gap-1 border-b border-slate-800 px-3 py-3 text-left transition-[background-color,color] duration-200 last:border-0 hover:bg-slate-800/60"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-xs font-medium text-slate-200">{row.heading}</span>
                    <span className="shrink-0 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-500">{sourceCategoryLabel(row.category, language)}</span>
                  </div>
                  <div className="truncate text-[11px] text-emerald-300/60">{row.path}:{row.startLine}</div>
                  <p className="line-clamp-2 text-[11px] leading-5 text-slate-500">{row.snippet}</p>
                </button>
              ))}
              {!searching && !searchError && knowledgeRows.length === 0 && <div className="p-3"><EmptyState title={t("Không tìm thấy trong tri thức hiện hành", "No matches in current knowledge")} text={t("Thử từ khóa khác hoặc bỏ bộ lọc chuyên mục.", "Try another keyword or remove the category filter.")} /></div>}
            </>
          ) : (
            <>
              {visibleFiles.map((row) => (
                <button key={row.path} type="button" onClick={() => { setEditorOpen(true); void openFile(row, styleOnly ? "style" : "source"); }} className={`grid w-full grid-cols-[minmax(0,1fr)_7rem_5rem] gap-3 border-b border-slate-800 px-3 py-2.5 text-left text-xs transition-[background-color,color] duration-200 last:border-0 hover:bg-slate-800/60 max-[430px]:grid-cols-[minmax(0,1fr)_auto] ${studio.preview?.path === row.path ? "bg-emerald-300/7" : ""}`}>
                  <span className="grid min-w-0 gap-0.5" title={row.path}>
                    <span className="truncate font-medium text-slate-300">{row.path.split("/").at(-1)}</span>
                  </span>
                  <span className="truncate text-slate-500 max-[430px]:hidden">{sourceCategoryLabel(row.category, language)}</span>
                  <span className="text-right text-slate-600">{row.bytes ? humanBytes(row.bytes) : ""}</span>
                </button>
              ))}
              {fileRows.length === 0 && <div className="p-3"><EmptyState title={t("Không có nguồn phù hợp", "No matching source")} text={styleOnly ? t("Mở trình soạn thảo phong cách để tạo mới hoặc nhập mẫu văn phong.", "Open the style editor to create or import a style sample.") : t("Thử bỏ bộ lọc hoặc đồng bộ lại để dựng lại Chỉ mục truyện.", "Try removing filters or Resync to rebuild Story Index.")} /></div>}
            </>
          )}
        </div>
        {(styleOnly || libraryOnly || worldOnly || !query) && <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{t("Trang", "Page")} {Math.min(page, pageCount)}/{pageCount} · {fileRows.length} {t("bản ghi", "records")}</span>
          <div className="flex gap-1">
            <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}
              aria-label={t("Trang trước", "Previous page")}
              className="rounded border border-border px-2 py-1 text-foreground disabled:opacity-35">←</button>
            <button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)}
              aria-label={t("Trang sau", "Next page")}
              className="rounded border border-border px-2 py-1 text-foreground disabled:opacity-35">→</button>
          </div>
        </div>}
      </Panel>
      <StudioSecondaryDrawer open={editorOpen} wide title={worldOnly ? t("Chi tiết thế giới", "World detail") : libraryOnly ? t("Chi tiết thư viện", "Library detail") : styleOnly ? t("Trình soạn thảo phong cách", "Style editor") : t("Trình soạn thảo tri thức", "Knowledge editor")} subtitle={busy === "read" ? t("Đang đọc nguồn…", "Reading source…") : undefined} onClose={() => setEditorOpen(false)}>
        {studio.preview && !/\.md$/i.test(studio.preview.path)
          ? <FilePreviewBlock preview={studio.preview} />
          : <KnowledgeEditor studio={studio} styleOnly={styleOnly} />}
      </StudioSecondaryDrawer>
      </div>
    </div>
  );
}
