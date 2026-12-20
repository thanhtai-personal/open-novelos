import { Search } from "lucide-react";
import { useState } from "react";
import { SecondaryDrawerButton, StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";
import type { UiLanguage } from "@/shared/i18n/ui-language";
import {
  IDEA_CREATIVE_SCOPES,
  IDEA_ROLES,
  IDEA_STATUSES,
  IDEA_TYPES,
  useIdeasTab,
} from "@/modules/studio/presentation/hooks/useIdeasTab";
import {
  ideaCreativeScopeLabel,
  ideaStatusLabel,
  ideaTypeLabel,
} from "@/modules/studio/presentation/utils/ideaLabels";

type IdeasController = ReturnType<typeof useIdeasTab>;
type Translator = (vi: string, en: string) => string;

export function IdeaFilters({
  ideas,
  language,
  t,
}: {
  ideas: IdeasController;
  language: UiLanguage;
  t: Translator;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeCount = [ideas.status, ideas.type, ideas.role, ideas.creativeScope].filter((value) => value !== "ALL").length;
  return (
    <div className="sticky top-0 z-20 flex items-center gap-2 border-y border-border/70 bg-background/95 py-2 backdrop-blur">
      <label className="relative block min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input value={ideas.query} onChange={(event) => ideas.setQuery(event.target.value)} placeholder={t("Tìm theo ID, tên, scope, tag...", "Search by ID, title, scope, tag...")} className="w-full rounded-md border border-input bg-background/70 py-2 pl-9 pr-3 text-sm outline-none focus:border-jade" />
      </label>
      <SecondaryDrawerButton label={t("Bộ lọc", "Filters")} activeCount={activeCount} onClick={() => setFiltersOpen(true)} />
      <StudioSecondaryDrawer open={filtersOpen} title={t("Bộ lọc ý tưởng", "Idea filters")} onClose={() => setFiltersOpen(false)}>
        <div className="grid gap-3">
      <label className="grid gap-1.5 text-xs text-muted-foreground">
        <span>{t("Trạng thái", "Status")}</span>
      <select value={ideas.status} onChange={(event) => ideas.setStatus(event.target.value as (typeof IDEA_STATUSES)[number])} className="h-11 rounded-md border border-input px-3 text-sm">
        {IDEA_STATUSES.map((value) => <option key={value} value={value}>{ideaStatusLabel(value, language)}</option>)}
      </select>
      </label>
      <label className="grid gap-1.5 text-xs text-muted-foreground">
        <span>{t("Loại", "Type")}</span>
      <select value={ideas.type} onChange={(event) => ideas.setType(event.target.value as (typeof IDEA_TYPES)[number])} className="h-11 rounded-md border border-input px-3 text-sm">
        {IDEA_TYPES.map((value) => <option key={value} value={value}>{ideaTypeLabel(value, language)}</option>)}
      </select>
      </label>
      <label className="grid gap-1.5 text-xs text-muted-foreground">
        <span>{t("Vai trò", "Role")}</span>
      <select value={ideas.role} onChange={(event) => ideas.setRole(event.target.value as (typeof IDEA_ROLES)[number])} className="h-11 rounded-md border border-input px-3 text-sm">
        {IDEA_ROLES.map((value) => <option key={value} value={value}>{value === "ALL" ? t("Mọi vai trò", "All roles") : value === "PROJECT" ? t("Ý tưởng dự án", "Project ideas") : t("Mẫu tham chiếu", "Source patterns")}</option>)}
      </select>
      </label>
      <label className="grid gap-1.5 text-xs text-muted-foreground">
        <span>{t("Phạm vi sử dụng", "Creative scope")}</span>
      <select value={ideas.creativeScope} onChange={(event) => ideas.setCreativeScope(event.target.value as (typeof IDEA_CREATIVE_SCOPES)[number])} className="h-11 rounded-md border border-input px-3 text-sm" aria-label={t("Phạm vi sử dụng", "Creative scope")}>
        {IDEA_CREATIVE_SCOPES.map((value) => <option key={value} value={value}>{ideaCreativeScopeLabel(value, language)}</option>)}
      </select>
      </label>
      {activeCount > 0 ? (
        <button
          type="button"
          onClick={() => {
            ideas.setStatus("ALL" as (typeof IDEA_STATUSES)[number]);
            ideas.setType("ALL" as (typeof IDEA_TYPES)[number]);
            ideas.setRole("ALL" as (typeof IDEA_ROLES)[number]);
            ideas.setCreativeScope("ALL" as (typeof IDEA_CREATIVE_SCOPES)[number]);
          }}
          className="min-h-11 rounded-md border border-border px-3 text-sm text-foreground hover:bg-secondary"
        >
          {t("Xóa bộ lọc", "Clear filters")}
        </button>
      ) : null}
        </div>
      </StudioSecondaryDrawer>
    </div>
  );
}
