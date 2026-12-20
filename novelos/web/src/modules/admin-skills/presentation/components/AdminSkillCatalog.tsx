import { useMemo, useState } from "react";
import { Activity, Bot, ChevronDown, ChevronRight, Layers3 } from "lucide-react";
import { adminSkillMetadataList, type AdminSkill } from "@/modules/admin-skills/domain/admin-skill.types";
import { AdminSkillBadge, GlobalScopeBadge, ProjectScopeBadge, PromotionStatusBadge, SkillLifecycleBadge } from "@/modules/admin-skills/presentation/components/AdminSkillBadge";
import { SKILLS_PAGE_SIZE, useAdminSkillCatalogPagination } from "@/modules/admin-skills/presentation/hooks/useAdminSkillCatalogPagination";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { ListPagination } from "@/shared/presentation/ListPagination";

type SkillGroup = { key: string; latest: AdminSkill; versions: AdminSkill[] };

function groupSkillVersions(rows: AdminSkill[]): SkillGroup[] {
  const groups = new Map<string, AdminSkill[]>();
  for (const row of rows) {
    const key = `${row.projectId ?? "system"}:${row.slug}`;
    const versions = groups.get(key);
    if (versions) versions.push(row); else groups.set(key, [row]);
  }
  return Array.from(groups, ([key, versions]) => {
    const sorted = [...versions].sort((a, b) => b.version - a.version);
    return { key, latest: sorted[0], versions: sorted };
  });
}

export function AdminSkillCatalog({ rows, selectedId, loadingId, onSelect, filterKey = "" }: { rows: AdminSkill[]; selectedId?: string; loadingId?: string; onSelect: (id: string) => void; filterKey?: string; }) {
  const { t } = useUiLanguage();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  // Grouping can be recomputed after refresh without resetting the current page.
  const groups = useMemo(() => groupSkillVersions(rows), [rows]);
  const { currentPage, setPage, visibleRows } = useAdminSkillCatalogPagination(groups, filterKey);
  if (!rows.length) return <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("Không có kỹ năng nào khớp bộ lọc.", "No skills match these filters.")}</div>;

  const toggle = (key: string) => setExpanded((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  return <>
    <div className="overflow-hidden rounded-lg border border-border/70 bg-card/70">
      {visibleRows.map((group) => {
        const open = expanded.has(group.key);
        const hasHistory = group.versions.length > 1;
        return <div key={group.key} className="border-b border-border/70 last:border-b-0">
          <SkillRow row={group.latest} selectedId={selectedId} loadingId={loadingId} onSelect={onSelect} trailing={hasHistory ? <button type="button" aria-expanded={open} aria-label={open ? t("Thu gọn lịch sử phiên bản", "Collapse version history") : t("Mở lịch sử phiên bản", "Expand version history")} onClick={(event) => { event.stopPropagation(); toggle(group.key); }} className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"><span>{group.versions.length} {t("phiên bản", "versions")}</span>{open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</button> : undefined} />
          <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${open && hasHistory ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}><div className="overflow-hidden"><div className="border-t border-border/50 bg-black/10 pl-7">{group.versions.slice(1).map((row) => <SkillRow key={row.id} row={row} selectedId={selectedId} loadingId={loadingId} onSelect={onSelect} compact />)}</div></div></div>
        </div>;
      })}
    </div><ListPagination page={currentPage} pageSize={SKILLS_PAGE_SIZE} totalItems={groups.length} onPageChange={setPage} />
  </>;
}

function SkillRow({ row, selectedId, loadingId, onSelect, trailing, compact = false }: { row: AdminSkill; selectedId?: string; loadingId?: string; onSelect: (id: string) => void; trailing?: React.ReactNode; compact?: boolean }) {
  const { t } = useUiLanguage();
  const selected = selectedId === row.id; const loading = loadingId === row.id;
  const languages = adminSkillMetadataList(row, "languages");
  const genres = adminSkillMetadataList(row, "genres");
  return <div className={`group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 border-l-2 text-left transition-colors ${compact ? "p-2.5" : "p-3"} ${selected ? "border-l-jade bg-jade/7" : "border-l-transparent hover:bg-card/55"}`}>
    <button type="button" aria-label={t(`Mở ${row.name} phiên bản ${row.version}`, `Open ${row.name} v${row.version}`)} onClick={() => onSelect(row.id)} className={`grid ${compact ? "h-8 w-8" : "h-9 w-9"} place-items-center rounded-md border ${selected ? "border-jade/30 bg-jade/10" : "border-border bg-card/50"}`}>{row.createdByType === "GPT" ? <Bot className="h-4 w-4 text-jade" /> : <Layers3 className="h-4 w-4 text-amber-200" />}</button>
    <button type="button" aria-current={selected ? "true" : undefined} onClick={() => onSelect(row.id)} className="min-w-0 text-left"><span className="flex flex-wrap items-center gap-1.5"><strong className="truncate text-sm text-foreground">{row.name}</strong>{row.projectId ? <ProjectScopeBadge /> : <GlobalScopeBadge />}<AdminSkillBadge>{localizeUiEnum(row.category, t)}</AdminSkillBadge>{languages.map((value) => <AdminSkillBadge key={`language:${value}`}>{localizeUiEnum(value, t)}</AdminSkillBadge>)}{genres.slice(0, 2).map((value) => <AdminSkillBadge key={`genre:${value}`}>{localizeUiEnum(value, t)}</AdminSkillBadge>)}<SkillLifecycleBadge status={row.status} /><PromotionStatusBadge status={row.promotionStatus} /></span>{compact ? null : <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground">{row.description}</span>}<span className={`${compact ? "mt-1" : "mt-2"} flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground`}><span>{row.project?.name ?? (row.projectId ? t("Kỹ năng của dự án", "Project skill") : t("Toàn hệ thống", "System-wide"))}</span><span aria-hidden="true">·</span><span>v{row.version}</span><span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/40 px-1.5 py-0.5 font-medium text-foreground" title={t("Tổng số lần kỹ năng được sử dụng", "Total number of skill uses")}><Activity className="h-3 w-3 text-jade" aria-hidden="true" /><span>{row.usageCount.toLocaleString()}</span><span className="font-normal text-muted-foreground">{t("lượt dùng", "uses")}</span></span>{loading ? <><span aria-hidden="true">·</span><span className="inline-flex items-center gap-1 text-jade"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />{t("Đang tải chi tiết", "Loading detail")}</span></> : null}</span></button>
    <div className="mt-1 flex items-center">{trailing ?? <ChevronRight className={`h-4 w-4 transition-transform ${selected ? "translate-x-0.5 text-jade" : "text-muted-foreground group-hover:translate-x-0.5"}`} />}</div>
  </div>;
}
