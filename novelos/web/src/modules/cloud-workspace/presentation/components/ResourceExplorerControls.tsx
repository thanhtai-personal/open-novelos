import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  ResourceExplorerFacetCounts,
  WorkspaceSyncRecord,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum, localizeUiTag } from "@/shared/i18n/ui-enum-labels";
import { resourceSourceFormat } from "@/modules/cloud-workspace/domain/resource-explorer-config";

export type ExplorerGroup = "none" | "type" | "category" | "status";
export type ExplorerSort = "default" | "title-asc" | "title-desc" | "updated-desc";

type Facet = { value: string; count: number };
type Props = {
  records: WorkspaceSyncRecord[];
  facetCounts?: ResourceExplorerFacetCounts;
  paged: boolean;
  type: string;
  category: string;
  status: string;
  tag: string;
  format: string;
  scope: string;
  group: ExplorerGroup;
  sort: ExplorerSort;
  compact: boolean;
  sceneTypeFilter?: boolean;
  serverExplorerView?: "source" | "style" | "worldHistory" | "library";
  onType: (value: string) => void;
  onCategory: (value: string) => boolean | void;
  onStatus: (value: string) => boolean | void;
  onTag: (value: string) => boolean | void;
  onFormat: (value: string) => void;
  onScope: (value: string) => void;
  onGroup: (value: ExplorerGroup) => void;
  onSort: (value: ExplorerSort) => void;
  onCompact: (value: boolean) => void;
  onClear: () => void;
};

function facets(records: WorkspaceSyncRecord[], values: (record: WorkspaceSyncRecord) => string[]) {
  const counts = new Map<string, number>();
  for (const record of records) {
    for (const value of new Set(values(record).filter(Boolean))) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts].map(([value, count]) => ({ value, count }))
    .sort((a, b) => a.value.localeCompare(b.value, "vi"));
}

function FacetSelect({ label, value, rows, all, onChange }: {
  label: string; value: string; rows: Facet[]; all: string; onChange: (value: string) => void;
}) {
  const { t } = useUiLanguage();
  return <label className="grid min-w-0 max-w-full flex-1 basis-[calc(50%-0.25rem)] gap-1 text-xs text-muted-foreground sm:min-w-28 sm:max-w-60 sm:flex-none sm:basis-auto">
    <span className="break-words">{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)}
      className="h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-background px-2 text-foreground">
      <option value="">{all}</option>
      {value && !rows.some((row) => row.value === value) ? <option value={value}>{localizeUiTag(value, t)}</option> : null}
      {rows.map((row) => <option key={row.value} value={row.value}>
        {row.value === "__unclassified__" ? t("Chưa phân loại", "Unclassified") : localizeUiTag(row.value, t)} ({row.count})
      </option>)}
    </select>
  </label>;
}

export function ResourceExplorerControls(props: Props) {
  const { t } = useUiLanguage();
  const panelId = useId();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
      if (event.key !== "Tab" || !panel.current) return;
      const focusable = [...panel.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]),input:not([disabled]),select:not([disabled])',
      )];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first && last) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last && first) {
        event.preventDefault(); first.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 640px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener("change", closeOnDesktop);
      document.removeEventListener("keydown", onKeyDown);
      if (openButton.current?.getClientRects().length) openButton.current.focus();
    };
  }, [mobileOpen]);
  const types = useMemo(() => props.facetCounts?.type ?? facets(props.records, (row) => [row.recordType]), [props.facetCounts?.type, props.records]);
  const categories = useMemo(() => props.facetCounts?.category ?? facets(props.records, (row) => [row.subtype || "__unclassified__"]), [props.facetCounts?.category, props.records]);
  const statuses = useMemo(() => props.facetCounts?.status ?? facets(props.records, (row) => [row.status]), [props.facetCounts?.status, props.records]);
  const tags = useMemo(() => props.facetCounts?.tag ?? facets(props.records, (row) => row.tags ?? []), [props.facetCounts?.tag, props.records]);
  const formats = useMemo(() => props.facetCounts?.format ?? facets(props.records, (row) => [resourceSourceFormat(row.sourceRef)]), [props.facetCounts?.format, props.records]);
  const scopes = useMemo(() => props.facetCounts?.scope ?? facets(props.records, (row) => row.scope ? [row.scope] : []), [props.facetCounts?.scope, props.records]);
  const hasFilters = Boolean(props.type || props.category || props.status || props.tag || props.format || props.scope);
  const sceneTypes = useMemo(() => props.facetCounts?.sceneType ?? facets(props.records, (row) => row.sceneType ? [row.sceneType] : []), [props.facetCounts?.sceneType, props.records]);
  const serverTypes = props.serverExplorerView === "library" ? ["IDEA", "MOTIF"]
    : props.serverExplorerView === "style" ? ["DOCUMENT"]
    : props.serverExplorerView === "worldHistory" ? ["DOCUMENT", "PROJECT_DATA", "ENTITY"]
    : ["DOCUMENT", "PROJECT_DATA", "ENTITY", "IDEA", "MOTIF", "SKILL"];
  const serverFormats = [...new Set(["md", "txt", "pdf", "png", "jpg", "jpeg", "webp",
    "mp4", "mov", "json", "csv", "html", ...formats.map((row) => row.value)])];
  const activeFilters = [
    [t("Loại", "Type"), props.type, props.onType],
    [props.sceneTypeFilter ? t("Loại cảnh", "Scene type") : t("Danh mục", "Category"), props.category, props.onCategory],
    [t("Trạng thái", "Status"), props.status, props.onStatus],
    [t("Nhãn", "Tag"), props.tag, props.onTag],
    [t("Định dạng", "Format"), props.format, props.onFormat],
    [t("Phạm vi", "Scope"), props.scope, props.onScope],
  ] as const;

  const activeFilterCount = activeFilters.filter(([, value]) => Boolean(value)).length;
  // Content first: the filter tower stays collapsed by default on every
  // explorer tab (source/style included) and opens only on demand.
  const panelVisible = mobileOpen || desktopOpen;

  return <>
    <button ref={openButton} type="button" aria-expanded={mobileOpen || desktopOpen} aria-controls={panelId}
      onClick={() => { if (window.matchMedia("(min-width: 640px)").matches) setDesktopOpen((value) => !value); else setMobileOpen(true); }}
      className="mb-3 rounded-md border border-border px-3 py-2 text-xs text-foreground">
      {desktopOpen ? t("Thu gọn bộ lọc", "Hide filters") : t("Bộ lọc", "Filters")}{activeFilterCount ? ` · ${t("đang lọc", "filtering")} ${activeFilterCount}` : ""}
    </button>
    {mobileOpen ? <button type="button" aria-label={t("Đóng bộ lọc", "Close filters")}
      className="studio-scrim fixed inset-0 z-[90] cursor-default sm:hidden"
      onClick={() => setMobileOpen(false)} /> : null}
    <div id={panelId} ref={panel} role={mobileOpen ? "dialog" : undefined}
      aria-modal={mobileOpen ? true : undefined}
      aria-label={mobileOpen ? t("Bộ lọc tài nguyên", "Resource filters") : undefined}
      className={`mb-3 min-w-0 max-w-full gap-3 overflow-x-hidden rounded-xl border border-border bg-card p-3 [grid-template-columns:minmax(0,1fr)] ${mobileOpen
        ? "studio-dialog-surface fixed inset-x-0 bottom-0 z-[91] grid max-h-[88dvh] w-full max-w-[100vw] overflow-y-auto rounded-t-2xl sm:static sm:max-h-none sm:w-auto sm:overflow-visible sm:rounded-xl"
        : panelVisible ? "hidden sm:grid" : "hidden"}`}>
    {mobileOpen ? <div className="flex min-w-0 items-center justify-between gap-2 sm:hidden">
      <span className="min-w-0 break-words text-sm font-semibold text-foreground">
        {t("Bộ lọc", "Filters")}{activeFilterCount ? ` · ${t("đang lọc", "filtering")} ${activeFilterCount}` : ""}
      </span>
      <button ref={closeButton} type="button" onClick={() => setMobileOpen(false)}
        aria-label={t("Đóng bộ lọc", "Close filters")}
        className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md border border-border px-3 text-xs text-foreground">
        <span aria-hidden="true">✕</span> {t("Đóng", "Close")}
      </button>
    </div> : null}
    <div className="flex min-w-0 flex-wrap items-end gap-2">
      {props.serverExplorerView ? <label className="grid min-w-0 max-w-full flex-1 basis-[calc(50%-0.25rem)] gap-1 text-xs text-muted-foreground sm:min-w-28 sm:max-w-60 sm:flex-none sm:basis-auto">
        <span className="break-words">{t("Loại", "Type")}</span>
        <select value={props.type} onChange={(event) => props.onType(event.target.value)}
          className="h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-background px-2 text-foreground">
          <option value="">{t("Mọi loại", "All types")}</option>
          {serverTypes.map((value) => {
            const count = types.find((row) => row.value === value)?.count;
            return <option key={value} value={value}>{localizeUiEnum(value, t)}{count === undefined ? "" : ` (${count})`}</option>;
          })}
        </select>
      </label> : !props.paged && types.length > 1 ? <FacetSelect label={t("Loại", "Type")} value={props.type} rows={types}
        all={t("Mọi loại", "All types")} onChange={props.onType} /> : null}
      {props.serverExplorerView && !props.sceneTypeFilter ? <FacetSelect label={t("Danh mục", "Category")} value={props.category} rows={categories}
        all={t("Mọi danh mục", "All categories")} onChange={props.onCategory} />
        : !props.paged && categories.length > 1 ? <FacetSelect label={t("Danh mục", "Category")} value={props.category} rows={categories}
        all={t("Mọi danh mục", "All categories")} onChange={props.onCategory} /> : null}
      {props.sceneTypeFilter ? <FacetSelect label={t("Loại cảnh", "Scene type")} value={props.category} rows={sceneTypes}
        all={t("Mọi loại cảnh", "All scene types")} onChange={props.onCategory} /> : null}
      {props.paged || statuses.length > 1 || props.status ? <FacetSelect label={t("Trạng thái", "Status")} value={props.status} rows={statuses}
        all={t("Mọi trạng thái", "All statuses")} onChange={props.onStatus} /> : null}
      {props.paged || tags.length > 0 || props.tag ? <FacetSelect label={t("Nhãn", "Tag")} value={props.tag} rows={tags}
        all={t("Mọi nhãn", "All tags")} onChange={props.onTag} /> : null}
      {props.serverExplorerView ? <label className="grid min-w-0 max-w-full flex-1 basis-[calc(50%-0.25rem)] gap-1 text-xs text-muted-foreground sm:min-w-28 sm:max-w-60 sm:flex-none sm:basis-auto">
        <span className="break-words">{t("Định dạng", "Format")}</span>
        <select value={props.format} onChange={(event) => props.onFormat(event.target.value)}
          className="h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-background px-2 text-foreground">
          <option value="">{t("Mọi định dạng", "All formats")}</option>
          {serverFormats.map((value) => {
            const count = formats.find((row) => row.value === value)?.count;
            return <option key={value} value={value}>{value.toUpperCase()}{count === undefined ? "" : ` (${count})`}</option>;
          })}
        </select>
      </label> : !props.paged && formats.length > 1 ? <FacetSelect label={t("Định dạng", "Format")} value={props.format} rows={formats}
        all={t("Mọi định dạng", "All formats")} onChange={props.onFormat} /> : null}
      {props.serverExplorerView ? <label className="grid min-w-0 max-w-full flex-1 basis-[calc(50%-0.25rem)] gap-1 text-xs text-muted-foreground sm:min-w-28 sm:max-w-60 sm:flex-none sm:basis-auto">
        <span className="break-words">{t("Phạm vi", "Scope")}</span>
        <select value={props.scope} onChange={(event) => props.onScope(event.target.value)}
          className="h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-background px-2 text-foreground">
          <option value="">{t("Mọi phạm vi", "All scopes")}</option>
          {["GLOBAL", "AUTHOR", "PROJECT"].map((value) => {
            const count = scopes.find((row) => row.value === value)?.count;
            return <option key={value} value={value}>{localizeUiEnum(value, t)}{count === undefined ? "" : ` (${count})`}</option>;
          })}
        </select>
      </label> : !props.paged && scopes.length > 1 ? <FacetSelect label={t("Phạm vi", "Scope")} value={props.scope} rows={scopes}
        all={t("Mọi phạm vi", "All scopes")} onChange={props.onScope} /> : null}
      {hasFilters ? <button type="button" onClick={props.onClear} className="h-9 rounded-md border border-border px-3 text-xs text-foreground hover:bg-secondary">
        {t("Xóa bộ lọc", "Clear filters")}
      </button> : null}
    </div>
    {hasFilters ? <div className="flex min-w-0 flex-wrap gap-1" aria-label={t("Bộ lọc đang dùng", "Active filters")}>
      {activeFilters.filter(([, value]) => Boolean(value)).map(([label, value, clear]) =>
        <button key={label} type="button" onClick={() => clear("")}
          aria-label={`${t("Xóa", "Remove")} ${label}: ${localizeUiTag(value, t)}`}
          className="max-w-full break-words rounded-full border border-jade/30 bg-jade/5 px-2 py-1 text-left text-xs text-jade hover:bg-jade/10">
          {label}: {value === "__unclassified__" ? t("Chưa phân loại", "Unclassified") : localizeUiTag(value, t)} ×
        </button>)}
    </div> : null}
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <label className="flex min-w-0 flex-1 basis-[calc(50%-0.25rem)] items-center gap-2 text-xs text-muted-foreground sm:flex-none sm:basis-auto">
        <span className="shrink-0">{t("Nhóm", "Group")}</span>
        <select value={props.group} onChange={(event) => props.onGroup(event.target.value as ExplorerGroup)}
          className="h-8 min-w-0 max-w-full flex-1 truncate rounded-md border border-input bg-background px-2 text-foreground sm:flex-none">
          <option value="none">{t("Không nhóm", "None")}</option>
          <option value="type">{t("Theo loại", "By type")}</option>
          <option value="category">{t("Theo danh mục", "By category")}</option>
          <option value="status">{t("Theo trạng thái", "By status")}</option>
        </select>
      </label>
      {!props.paged || props.serverExplorerView ? <label className="flex min-w-0 flex-1 basis-[calc(50%-0.25rem)] items-center gap-2 text-xs text-muted-foreground sm:flex-none sm:basis-auto">
        <span className="shrink-0">{t("Sắp xếp", "Sort")}</span>
        <select value={props.sort} onChange={(event) => props.onSort(event.target.value as ExplorerSort)}
          className="h-8 min-w-0 max-w-full flex-1 truncate rounded-md border border-input bg-background px-2 text-foreground sm:flex-none">
          <option value="default">{t("Mặc định", "Default")}</option>
          <option value="title-asc">{t("Tên A–Z", "Title A–Z")}</option>
          <option value="title-desc">{t("Tên Z–A", "Title Z–A")}</option>
          <option value="updated-desc">{t("Mới cập nhật", "Recently updated")}</option>
        </select>
      </label> : null}
      <button type="button" aria-pressed={props.compact} onClick={() => props.onCompact(!props.compact)}
        className="h-8 rounded-md border border-border px-2 text-xs text-foreground hover:bg-secondary aria-pressed:border-jade/40 aria-pressed:bg-jade/10">
        {t("Danh sách gọn", "Compact list")}
      </button>
      {props.paged && props.facetCounts ? <span className="text-[11px] text-muted-foreground">
        {t("Số lượng theo bộ lọc hiện tại", "Counts for the current filters")}
      </span> : null}
      <span className="text-[11px] text-muted-foreground">
        {props.paged ? t("Số lượng danh mục trên trang hiện tại", "Category counts on this page")
          : t("Tổng theo màn hình, trước khi lọc", "View totals before filters")}
      </span>
    </div>
    </div>
  </>;
}
