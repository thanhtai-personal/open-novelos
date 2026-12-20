import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { cloudWorkspaceRecordDetailQuery, cloudWorkspaceResourceExplorerPageQuery } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import type { CloudBrowseRecordType, CloudRecordSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ResourceReferencePicker({ projectId, userId, onClose }: {
  projectId: string; userId: string | null; onClose: () => void;
}) {
  const { t } = useUiLanguage();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [type, setType] = useState<CloudBrowseRecordType | "">("");
  const [selected, setSelected] = useState<CloudRecordSummary | null>(null);
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);
  const listing = useQuery(cloudWorkspaceResourceExplorerPageQuery(userId, projectId, {
    view: "referencePicker", page, pageSize: 20,
    q: debouncedSearch || undefined,
    recordType: type || undefined,
    sort: "updated-desc",
  }));
  const results = useMemo(() => search.trim() === debouncedSearch && !listing.error
    ? listing.data?.items ?? [] : [], [search, debouncedSearch, listing.data, listing.error]);
  const totalCount = listing.data?.totalCount ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / 20));
  useEffect(() => { setPage(1); }, [search, type]);
  useEffect(() => { if (listing.data && page > pageCount) setPage(pageCount); },
    [listing.data, page, pageCount]);
  const detail = useQuery(cloudWorkspaceRecordDetailQuery(
    userId, projectId, selected?.recordType ?? "DOCUMENT", selected?.syncId ?? null,
    "CURRENT", Boolean(selected)));
  return <section aria-label={t("Chọn tài nguyên tham khảo", "Choose a reference resource")}
    className="my-3 grid gap-3 rounded-md border border-jade/25 bg-background/40 p-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-foreground">{t("Tài nguyên tham khảo", "Reference resources")}</h3>
      <button type="button" onClick={onClose} className="rounded border border-border px-2 py-1 text-xs text-foreground hover:bg-secondary">
        {t("Đóng", "Close")}
      </button>
    </div>
    <p className="text-xs text-muted-foreground">{t(
      "Chọn để đọc bên cạnh bản thảo. NovelOS không chèn nội dung hay tạo liên kết khi bạn xem.",
      "Choose a resource to read beside the draft. Viewing does not insert content or create links.",
    )}</p>
    <div className="flex flex-wrap gap-2">
      <input value={search} onChange={(event) => setSearch(event.target.value)}
        aria-label={t("Tìm tài nguyên tham khảo", "Search reference resources")}
        placeholder={t("Tìm tên, đường dẫn, nhãn…", "Search title, path, tag…")}
        className="min-w-0 flex-1 rounded border border-input bg-background px-3 py-2 text-sm text-foreground" />
      <select value={type} onChange={(event) => setType(event.target.value as CloudBrowseRecordType | "")}
        aria-label={t("Lọc loại tài nguyên", "Filter resource type")}
        className="rounded border border-input bg-background px-2 text-xs text-foreground">
        <option value="">{t("Mọi loại", "All types")}</option>
        {(["DOCUMENT", "ENTITY", "IDEA", "MOTIF", "SKILL"] as const)
          .map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
    </div>
    {listing.isPending || search.trim() !== debouncedSearch
      ? <p role="status" className="text-xs text-muted-foreground">{t("Đang tải tài nguyên…", "Loading resources…")}</p>
      : listing.error ? <p role="alert" className="text-xs text-destructive">{t("Không tải được tài nguyên.", "Unable to load resources.")}</p>
        : <p className="text-xs text-muted-foreground">{totalCount} {t("kết quả", "results")}</p>}
    <div className="grid gap-3 lg:grid-cols-[minmax(14rem,0.45fr)_minmax(0,1fr)]">
      <div className="max-h-72 overflow-auto rounded border border-border">
        {results.map((item) => <button key={`${item.recordType}:${item.syncId}:${item.versionId ?? ""}`}
          type="button" onClick={() => setSelected(item)}
          aria-current={selected?.syncId === item.syncId ? "true" : undefined}
          className="grid w-full gap-1 border-b border-border px-3 py-2 text-left text-xs hover:bg-secondary aria-current:bg-jade/10">
          <span className="font-medium text-foreground">{item.title}</span>
          <span className="truncate text-muted-foreground" title={item.sourceRef}>{item.recordType} · {item.sourceRef}</span>
        </button>)}
        {!listing.isPending && !listing.error && search.trim() === debouncedSearch && !results.length ? <p className="p-3 text-xs text-muted-foreground">{t("Không có tài nguyên phù hợp.", "No matching resources.")}</p> : null}
        {totalCount > 20 ? <div className="flex items-center justify-between gap-2 p-2 text-xs text-muted-foreground">
          <span>{t("Trang", "Page")} {page}/{pageCount}</span>
          <div className="flex gap-1">
            <button type="button" disabled={listing.isFetching || page <= 1} onClick={() => setPage(page - 1)}
              aria-label={t("Trang trước", "Previous page")} className="rounded border border-border px-2 disabled:opacity-35">←</button>
            <button type="button" disabled={listing.isFetching || page >= pageCount} onClick={() => setPage(page + 1)}
              aria-label={t("Trang sau", "Next page")} className="rounded border border-border px-2 disabled:opacity-35">→</button>
          </div>
        </div> : null}
      </div>
      <div className="max-h-72 overflow-auto rounded border border-border p-3 text-xs">
        {!selected ? <p className="text-muted-foreground">{t("Chọn một tài nguyên để đọc.", "Select a resource to read.")}</p>
          : detail.isPending ? <p role="status" className="text-muted-foreground">{t("Đang mở tài nguyên…", "Opening resource…")}</p>
            : detail.error ? <p role="alert" className="text-destructive">{t("Không mở được tài nguyên này.", "Unable to open this resource.")}</p>
              : <><h4 className="mb-2 font-semibold text-foreground">{detail.data?.title ?? selected.title}</h4>
                <pre className="whitespace-pre-wrap break-words leading-5 text-foreground/90">{detail.data?.contentMd ?? ""}</pre></>}
      </div>
    </div>
  </section>;
}
