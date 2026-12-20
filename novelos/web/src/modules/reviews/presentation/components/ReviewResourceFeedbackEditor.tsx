import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type {
  ResourceFeedbackInput,
  StoryResourceEffect,
} from "@/modules/reviews/domain/review.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const EFFECTS: Array<{
  value: StoryResourceEffect;
  vi: string;
  en: string;
}> = [
  { value: "UNKNOWN", vi: "Không quy kết", en: "No attribution" },
  { value: "POSITIVE", vi: "Có ích", en: "Helpful" },
  { value: "NEGATIVE", vi: "Gây hại", en: "Harmful" },
  { value: "NEUTRAL", vi: "Trung tính", en: "Neutral" },
];

export function ReviewResourceFeedbackEditor({
  feedback,
  disabled,
  expanded,
  onToggle,
  onChange,
}: {
  feedback: ResourceFeedbackInput[];
  disabled: boolean;
  expanded: boolean;
  onToggle: () => void;
  onChange: (value: ResourceFeedbackInput[]) => void;
}) {
  const { t } = useUiLanguage();

  if (!feedback.length) return null;

  function update(index: number, patch: Partial<ResourceFeedbackInput>) {
    onChange(
      feedback.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    );
  }

  return (
    <div className="mt-3 rounded-md border border-border bg-background/50">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm text-foreground transition-colors hover:bg-secondary"
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-jade" />
          {t("Quy kết resource nâng cao (tùy chọn)", "Advanced resource attribution (optional)")}
        </span>
        <ChevronDown
          className={`h-4 w-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ${
          expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="grid gap-2 border-t border-border p-3">
            <p className="text-xs leading-5 text-muted-foreground">
              {t(
                "Mặc định NovelOS không quy lỗi cho resource. Chỉ chọn Có ích/Gây hại khi bạn xác nhận tác động trực tiếp.",
                "NovelOS attributes nothing by default. Mark Helpful/Harmful only when you confirm a direct effect.",
              )}
            </p>
            {feedback.map((item, index) => (
              <div
                key={`${item.resourceType}:${item.resourceId}`}
                className="grid gap-2 rounded-md border border-border bg-card p-2.5 lg:grid-cols-[minmax(0,1fr)_10rem_minmax(12rem,1fr)] 2xl:grid-cols-1"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-jade">
                    {item.resourceType}
                  </div>
                  <div className="truncate font-mono text-xs text-muted-foreground" title={item.resourceId}>
                    {item.resourceId}
                  </div>
                </div>
                <select
                  value={item.effect}
                  disabled={disabled}
                  onChange={(event) =>
                    update(index, { effect: event.target.value as StoryResourceEffect })
                  }
                  className="rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground outline-none transition-colors focus:border-jade disabled:opacity-40"
                >
                  {EFFECTS.map((effect) => (
                    <option key={effect.value} value={effect.value}>
                      {t(effect.vi, effect.en)}
                    </option>
                  ))}
                </select>
                <input
                  value={item.note ?? ""}
                  disabled={disabled || item.effect === "UNKNOWN"}
                  onChange={(event) => update(index, { note: event.target.value })}
                  maxLength={2000}
                  placeholder={t("Ghi chú tác động (tùy chọn)", "Attribution note (optional)")}
                  className="rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground outline-none transition-colors focus:border-jade disabled:opacity-40"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
