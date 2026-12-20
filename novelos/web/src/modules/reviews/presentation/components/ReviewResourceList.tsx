import type { StoryResourceUsageView } from "@/modules/reviews/domain/review.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ReviewResourceList({ resources }: { resources: StoryResourceUsageView[] }) {
  const { t } = useUiLanguage();
  if (!resources.length) {
    return <p className="text-xs text-muted-foreground">{t("Đề xuất không khai báo tài nguyên sáng tác.", "No creative resources were declared for this proposal.")}</p>;
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {resources.map((row) => (
        <div key={`${row.resource_type}:${row.resource_id}:${row.resource_version ?? "na"}`} className="rounded-md border border-border bg-background/50 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-jade">{row.resource_type}</div>
          <div className="mt-1 break-all font-mono text-xs text-foreground">{row.resource_id}</div>
          {row.resource_version != null && <div className="mt-1 text-[11px] text-muted-foreground">v{row.resource_version}</div>}
          {Object.keys(row.usage_json ?? {}).length > 0 && (
            <pre className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap text-[11px] leading-4 text-muted-foreground">
              {JSON.stringify(row.usage_json, null, 2)}
            </pre>
          )}
        </div>
      ))}
    </div>
  );
}
