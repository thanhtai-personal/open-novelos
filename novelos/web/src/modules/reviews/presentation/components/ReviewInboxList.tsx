import type { StoryReviewListItem } from "@/modules/reviews/domain/review.types";
import { reviewTypeLabel } from "@/modules/reviews/presentation/review-labels";
import { isReviewEligible } from "@/modules/reviews/domain/review-approval-policy.mjs";
import { EmptyState } from "@/modules/studio/presentation/components/StudioUi";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDate, formatUiRelativeDate } from "@/shared/i18n/formatters";

export function ReviewInboxList({
  rows,
  selectedId,
  onSelect,
}: {
  rows: StoryReviewListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { language, t } = useUiLanguage();
  if (!rows.length) {
    return (
      <EmptyState
        title={t("Không có đề xuất chờ duyệt", "No proposals waiting for review")}
        text={t(
          "Đề xuất mới từ AI sẽ xuất hiện ở đây và không tự thay đổi canon.",
          "New AI proposals appear here and never change canon automatically.",
        )}
      />
    );
  }

  return (
    <div className="grid max-h-[72vh] gap-2 overflow-auto pr-1">
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => onSelect(row.id)}
          aria-current={selectedId === row.id || undefined}
          className={`min-h-11 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-jade ${
            selectedId === row.id
              ? "border-jade/50 bg-jade/[.07]"
              : "border-border bg-card/40 hover:border-jade/25 hover:bg-jade/[.035]"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-jade/15 px-1.5 py-0.5 text-[11px] font-medium text-jade">
              {t(...reviewTypeLabel(row.reviewType, row.targetType))}
            </span>
            {row.stale ? (
              <span className="rounded bg-amber-ink/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-ink">
                {t("Đã cũ — bấm để xem, chưa duyệt được", "Outdated — open to inspect, cannot approve yet")}
              </span>
            ) : !isReviewEligible(row) ? (
              <span className="rounded bg-amber-ink/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-ink">
                {t("Chưa duyệt được tại đây — bấm để xem", "Not approvable here yet — open to inspect")}
              </span>
            ) : null}
            <span
              className="ml-auto text-[11px] text-muted-foreground/80"
              title={formatUiDate(row.createdAt, language)}
            >
              {formatUiRelativeDate(row.createdAt, language)}
            </span>
          </div>
          <div className="mt-2 line-clamp-2 text-sm font-medium leading-6 text-foreground">
            {row.title}
          </div>
          {row.summary && (
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
              {row.summary}
            </p>
          )}
        </button>
      ))}
    </div>
  );
}
