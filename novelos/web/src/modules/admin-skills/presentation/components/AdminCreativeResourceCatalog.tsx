import { useState } from "react";
import { Activity, Archive, CheckCircle2, Repeat2, RotateCcw, Search, WandSparkles } from "lucide-react";
import type { AdminCreativeResourceType } from "@/modules/admin-skills/domain/admin-creative-resource.types";
import { useAdminCreativeResources } from "@/modules/admin-skills/presentation/hooks/useAdminCreativeResources";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { LoadingView } from "@/shared/presentation/LoadingView";

export function AdminCreativeResourceCatalog({ type }: { type: AdminCreativeResourceType }) {
  const { t } = useUiLanguage();
  const resources = useAdminCreativeResources(true, type);
  const motif = type === "MOTIF";
  const Icon = motif ? Repeat2 : WandSparkles;
  const label = motif ? t("Motif", "Motifs") : t("Phong cách", "Styles");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const statuses = [...new Set(resources.rows.map((row) => row.status))].sort();
  const term = query.trim().toLocaleLowerCase();
  const visibleRows = resources.rows.filter((row) =>
    (status === "all" || row.status === status) &&
    (!term || [row.name, row.category, row.summary, row.descriptionMd, row.project?.name]
      .some((value) => String(value ?? "").toLocaleLowerCase().includes(term))),
  );

  return <section>
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg border border-border bg-card"><Icon className="h-5 w-5 text-primary" /></span><div><h2 className="font-semibold text-foreground">{label}</h2><p className="mt-1 text-xs text-muted-foreground">{t(`${resources.rows.length} tài nguyên trong danh mục`, `${resources.rows.length} resources in registry`)}</p></div></div>
      <button type="button" disabled={resources.busy} onClick={() => void resources.load()} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 py-2 text-xs transition-colors hover:bg-secondary disabled:opacity-40"><RotateCcw className={`h-4 w-4 ${resources.busy ? "animate-spin" : ""}`} />{t("Làm mới", "Refresh")}</button>
    </div>
    <div className="mb-4 grid gap-3 rounded-md border border-border/60 bg-card/70 p-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
      <label className="relative block min-w-0 text-xs text-muted-foreground">
        <span className="mb-1.5 flex items-center gap-2"><Search className="h-3.5 w-3.5" />{t("Tìm theo tên, mô tả, nhóm", "Search name, description or category")}</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Tìm tài nguyên...", "Search resources...")}
          className="min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary" />
      </label>
      <label className="block text-xs text-muted-foreground">
        <span className="mb-1.5 block">{t("Trạng thái", "Status")}</span>
        <select value={status} onChange={(event) => setStatus(event.target.value)}
          className="min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">
          <option value="all">{t("Tất cả", "All")}</option>
          {statuses.map((option) => <option key={option} value={option}>{resourceStatusLabel(option, t)}</option>)}
        </select>
      </label>
    </div>
    <p role="status" className="mb-3 text-xs text-muted-foreground">{t(`Hiển thị ${visibleRows.length} / ${resources.rows.length} tài nguyên`, `Showing ${visibleRows.length} / ${resources.rows.length} resources`)}</p>
    <InlineNotice show={Boolean(resources.error)} tone="error" visibleClassName="mb-4">{resources.error}</InlineNotice>
    {resources.busy && !resources.rows.length ? <LoadingView className="min-h-[24rem] rounded-lg border border-border/70 bg-card/70" message={t("Đang tải tài nguyên…", "Loading resources…")} /> : visibleRows.length ? <div className="overflow-hidden rounded-lg border border-border/70 bg-card/70">{visibleRows.map((row) => {
      const overuseCount = row.overuseUsageCount ?? row.approvedUsageCount;
      const overuseReached = motif && Boolean(row.overuseWarningThreshold) && overuseCount >= (row.overuseWarningThreshold ?? Number.MAX_SAFE_INTEGER);
      return <article key={row.id} className="grid gap-3 border-b border-border/70 p-4 last:border-b-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-foreground">{row.name}</strong><span className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">{resourceCategoryLabel(row.category, t)}</span><span className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">{resourceStatusLabel(row.status, t)}</span></div><p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{row.summary || row.descriptionMd || t("Chưa có mô tả.", "No description yet.")}</p><div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><span>{row.project?.name ?? t("Toàn hệ thống", "System-wide")}</span><span className="inline-flex items-center gap-1 rounded-full border border-border bg-background/40 px-2 py-1 font-medium text-foreground" title={t("Tổng số nội dung đã tham chiếu tài nguyên này", "Total artifacts that referenced this resource")}><Activity className="h-3 w-3 text-jade" /><span>{row.usageCount.toLocaleString()}</span><span className="font-normal text-muted-foreground">{t("lượt dùng", "uses")}</span></span><span className="inline-flex items-center gap-1" title={t("Số lượt dùng nằm trong nội dung đã được duyệt", "Uses attached to approved artifacts")}><CheckCircle2 className="h-3 w-3" />{row.approvedUsageCount.toLocaleString()} {t("đã duyệt", "approved")}</span>{overuseReached ? <span className="font-medium text-amber-300">{t("Đạt ngưỡng cảnh báo lặp", "Overuse threshold reached")}</span> : null}</div></div>
        <button type="button" disabled={resources.archivingId === row.id} onClick={() => {
          if (window.confirm(t("Lưu trữ tài nguyên", "Archive resource") + ' "' + row.name + '"?')) void resources.archive(row.id);
        }} className="inline-flex min-h-10 min-w-52 items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40"><Archive className="h-4 w-4" />{resources.archivingId === row.id ? t("Đang lưu trữ…", "Archiving…") : t("Lưu trữ", "Archive")}</button>
      </article>;
    })}</div> : <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{resources.rows.length
      ? t("Không có tài nguyên khớp bộ lọc.", "No resources match these filters.")
      : t("Chưa có tài nguyên trong phạm vi này.", "No resources in this scope yet.")}</div>}
  </section>;
}

function resourceCategoryLabel(category: string, t: (vi: string, en: string) => string) {
  if (category === "STYLE_PROFILE") return t("Hồ sơ văn phong", "Style profile");
  if (category === "SCENE_DESCRIPTION") return t("Tài nguyên miêu tả cảnh", "Scene-description resource");
  return category;
}

function resourceStatusLabel(status: string, t: (vi: string, en: string) => string) {
  const labels: Record<string, readonly [string, string]> = {
    ACTIVE: ["Đang dùng", "Active"],
    DRAFT: ["Bản nháp", "Draft"],
    CONSIDERED: ["Đang cân nhắc", "Considered"],
    USED: ["Đã dùng", "Used"],
    REJECTED: ["Đã từ chối", "Rejected"],
    DEPRECATED: ["Ngừng khuyến nghị", "Deprecated"],
    ARCHIVED: ["Đã lưu trữ", "Archived"],
  };
  const pair = labels[status.trim().toUpperCase()];
  return pair ? t(pair[0], pair[1]) : status;
}
