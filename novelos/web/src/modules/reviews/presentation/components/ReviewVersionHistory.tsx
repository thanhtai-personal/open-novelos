import type { StoryVersionHistory } from "@/modules/reviews/domain/review.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDate } from "@/shared/i18n/formatters";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";

export function ReviewVersionHistory({ history }: { history: StoryVersionHistory | null }) {
  const { language, t } = useUiLanguage();
  if (!history?.versions.length) {
    return <p className="text-xs text-muted-foreground">{t("Chưa có lịch sử phiên bản.", "No version history yet.")}</p>;
  }

  return (
    <div className="max-h-64 overflow-auto border-t border-border/70">
      {history.versions.map((version) => (
        <div key={version.id} className="grid gap-1 border-b border-border/70 py-3 text-xs sm:grid-cols-[5rem_8rem_minmax(0,1fr)]">
          <div className="font-semibold text-foreground">v{version.versionNumber}</div>
          <div className="text-muted-foreground">{localizeUiEnum(version.status, t)}</div>
          <div className="min-w-0">
            <div className="truncate text-foreground/80">{version.changeSummary || t("Không có tóm tắt thay đổi", "No change summary")}</div>
            <div className="mt-1 text-[11px] text-muted-foreground">
              {version.createdBy.type}:{version.createdBy.id} · {formatUiDate(version.createdAt, language)}
              {version.reviewedBy ? ` · ${t("duyệt bởi", "reviewed by")} ${version.reviewedBy}` : ""}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
