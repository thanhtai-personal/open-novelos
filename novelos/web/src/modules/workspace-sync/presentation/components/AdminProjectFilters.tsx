import { Search, SlidersHorizontal } from "lucide-react";
import type { AdminProjectFilters as Filters } from "@/modules/workspace-sync/presentation/domain/admin-project-registry-policy.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function AdminProjectFilters({
  filters,
  onChange,
  statuses,
}: {
  filters: Filters;
  onChange: (next: Filters) => void;
  statuses: string[];
}) {
  const { t } = useUiLanguage();
  return (
    <div className="grid gap-3 rounded-lg border border-border bg-card/70 p-4 md:grid-cols-[minmax(0,1fr)_12rem_12rem]">
      <label className="block min-w-0">
        <span className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Search className="h-4 w-4" />
          {t("Tìm dự án, slug, tác giả", "Search project, slug, owner")}
        </span>
        <input type="search" value={filters.query} onChange={(event) => onChange({ ...filters, query: event.target.value })}
          placeholder={t("Tên dự án hoặc tác giả…", "Project or owner…")}
          className="min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
      </label>
      <label className="block min-w-0">
        <span className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <SlidersHorizontal className="h-4 w-4" /> {t("Quyền sở hữu", "Ownership")}
        </span>
        <select value={filters.ownership} onChange={(event) => onChange({ ...filters, ownership: event.target.value as Filters["ownership"] })}
          className="min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">
          <option value="all">{t("Tất cả", "All")}</option>
          <option value="ownerless">{t("Chưa có chủ", "Ownerless")}</option>
          <option value="owned">{t("Đã có chủ", "Owned")}</option>
        </select>
      </label>
      <label className="block min-w-0">
        <span className="mb-2 block text-xs font-medium text-muted-foreground">
          {t("Trạng thái", "Status")}
        </span>
        <select value={filters.status} onChange={(event) => onChange({ ...filters, status: event.target.value })}
          className="min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">
          <option value="all">{t("Mọi trạng thái", "All statuses")}</option>
          {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </label>
    </div>
  );
}
