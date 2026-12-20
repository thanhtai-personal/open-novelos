import {
  PROJECT_SUBVIEWS,
  projectDestinationHref,
  type ProjectDestination,
} from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { translateLegacyMessage } from "@/shared/i18n/catalog";
import { AppLink } from "@/shared/presentation/AppLink";

export function ProjectSubviewNavigation({
  projectId,
  destination,
  activeView,
  onSelectView,
}: {
  projectId: string;
  destination: ProjectDestination;
  activeView?: string;
  onSelectView?: (view: string) => void;
}) {
  const { language } = useUiLanguage();
  const items = PROJECT_SUBVIEWS[destination];
  if (!items?.length) return null;
  const resolvedView = items.some((item) => item.key === activeView) ? activeView : items[0].key;

  return (
    <nav
      aria-label={translateLegacyMessage(language, "Các chế độ làm việc", "Workspace views")}
      className="mb-6 flex min-h-11 items-end gap-x-1 overflow-x-auto border-b border-border bg-background px-2"
    >
      {items.map((item) => {
        const active = item.key === resolvedView;
        return (
          <AppLink
            key={item.key}
            href={projectDestinationHref(projectId, destination, item.key)}
            onClick={(event) => {
              if (!onSelectView) return;
              event.preventDefault();
              onSelectView(item.key);
            }}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center border-b-2 px-4 py-2 font-mono text-[11px] uppercase tracking-[.1em] transition-colors ${active ? "border-jade bg-jade/[.06] text-jade" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"}`}
          >
            {translateLegacyMessage(language, item.label, item.labelEn)}
          </AppLink>
        );
      })}
    </nav>
  );
}
