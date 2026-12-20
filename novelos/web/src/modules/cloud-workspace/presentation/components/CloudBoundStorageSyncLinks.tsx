import { Blocks, Github } from "lucide-react";
import { AppLink } from "@/shared/presentation/AppLink";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function CloudBoundStorageSyncLinks({ projectId }: { projectId: string }) {
  const { t } = useUiLanguage();
  const projectQuery = `?projectId=${encodeURIComponent(projectId)}`;

  return (
    <nav
      aria-label={t("Luồng đồng bộ dự án", "Project sync flows")}
      className="inline-flex h-9 shrink-0 items-center gap-1"
    >
      <AppLink
        href={`/settings/github-mcp${projectQuery}`}
        aria-label={t("Đồng bộ Cloud với GitHub", "Sync Cloud with GitHub")}
        title={t("Đồng bộ Cloud ↔ GitHub", "Sync Cloud ↔ GitHub")}
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <Github className="h-3.5 w-3.5" /><span className="hidden xl:inline">GitHub</span>
      </AppLink>
      <AppLink
        href={`/settings/notion-sync${projectQuery}`}
        aria-label={t("Đồng bộ Cloud với Notion", "Sync Cloud with Notion")}
        title={t("Đồng bộ Cloud ↔ Notion", "Sync Cloud ↔ Notion")}
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <Blocks className="h-3.5 w-3.5" /><span className="hidden xl:inline">Notion</span>
      </AppLink>
    </nav>
  );
}
