import type { ProjectDestination } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { projectDestinationHref } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { translateLegacyMessage } from "@/shared/i18n/catalog";
import { AppLink } from "@/shared/presentation/AppLink";

type WorkflowItem = {
  destination: ProjectDestination;
  label: string;
  labelEn: string;
  active: readonly ProjectDestination[];
};

const PRIMARY_WORKFLOW: ReadonlyArray<WorkflowItem> = [
  { destination: "overview", label: "Tổng quan", labelEn: "Overview", active: ["overview"] },
  { destination: "plan", label: "Kế hoạch", labelEn: "Plan", active: ["plan"] },
  { destination: "write", label: "Viết", labelEn: "Write", active: ["write"] },
  { destination: "knowledge", label: "Ngữ cảnh", labelEn: "Context", active: ["knowledge", "bible"] },
  { destination: "review", label: "Duyệt bản thảo", labelEn: "Review", active: ["review"] },
  { destination: "publish", label: "Xuất bản", labelEn: "Publish", active: ["publish"] },
];

export function StudioWorkflowNavigation({
  projectId,
  destination,
  onSelectDestination,
}: {
  projectId: string;
  destination: ProjectDestination;
  onSelectDestination?: (destination: ProjectDestination) => void;
}) {
  const { language, t } = useUiLanguage();
  const items: ReadonlyArray<WorkflowItem> = PRIMARY_WORKFLOW;

  return (
    <nav className="flex h-14 items-center gap-4 xl:gap-7" aria-label={t("Quy trình chính", "Primary workflow")}>
      {items.map((item) => {
        const active = item.active.includes(destination);
        return (
          <AppLink
            key={item.destination}
            href={projectDestinationHref(projectId, item.destination)}
            aria-current={active ? "page" : undefined}
            onClick={(event) => {
              if (!onSelectDestination) return;
              event.preventDefault();
              onSelectDestination(item.destination);
            }}
            className={`flex h-full max-w-24 items-center border-b-2 px-1 text-center text-xs leading-4 transition-colors ${active ? "border-jade font-medium text-jade" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {translateLegacyMessage(language, item.label, item.labelEn)}
          </AppLink>
        );
      })}
    </nav>
  );
}
