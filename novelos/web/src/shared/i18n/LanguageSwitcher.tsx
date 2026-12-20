import { Languages, MoreHorizontal } from "lucide-react";
import { useUiLanguage, type UiLanguage } from "@/shared/i18n/ui-language";
import type { UiMessageKey } from "@/shared/i18n/catalog";

const OPTIONS: ReadonlyArray<{
  value: UiLanguage;
  short: string;
  nameKey: UiMessageKey;
}> = [
  { value: "vi", short: "VI", nameKey: "language.vietnamese" },
  { value: "en", short: "EN", nameKey: "language.english" },
  { value: "zh", short: "中", nameKey: "language.chinese" },
  { value: "ko", short: "한", nameKey: "language.korean" },
  { value: "ja", short: "日", nameKey: "language.japanese" },
];

const PRIMARY_OPTIONS = OPTIONS.slice(0, 2);
const MORE_OPTIONS = OPTIONS.slice(2);

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, translate } = useUiLanguage();
  const selectedOption =
    OPTIONS.find((option) => option.value === language) ?? OPTIONS[0];

  return (
    <>
      <div
        className="language-switcher__full inline-flex h-9 shrink-0 items-center rounded-md border border-border bg-background/60 p-1"
        aria-label={translate("language.choose")}
      >
        {!compact && (
          <Languages className="mx-1.5 h-3.5 w-3.5 text-muted-foreground" />
        )}
        {PRIMARY_OPTIONS.map((option) => (
          <LanguageOption
            key={option.value}
            option={option}
            active={language === option.value}
            onSelect={() => setLanguage(option.value)}
            translate={translate}
          />
        ))}
        <details className="relative">
          <summary
            aria-label={translate("language.more")}
            className={`flex h-7 cursor-pointer list-none items-center justify-center rounded px-1.5 text-[11px] font-semibold transition-[background-color,color] duration-200 [&::-webkit-details-marker]:hidden ${
              MORE_OPTIONS.some((option) => language === option.value)
                ? "bg-jade/15 text-jade"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">{translate("language.more")}</span>
          </summary>
          <div className="absolute right-0 top-[calc(100%+.35rem)] z-50 flex gap-1 rounded-md border border-border bg-card p-1 shadow-xl">
            {MORE_OPTIONS.map((option) => (
              <LanguageOption
                key={option.value}
                option={option}
                active={language === option.value}
                onSelect={() => setLanguage(option.value)}
                translate={translate}
              />
            ))}
          </div>
        </details>
      </div>
      <span
        className="language-switcher__selected shrink-0 px-1 text-[11px] font-semibold text-jade"
        aria-label={translate(selectedOption.nameKey)}
        title={translate(selectedOption.nameKey)}
      >
        {selectedOption.short}
      </span>
    </>
  );
}

function LanguageOption({
  option,
  active,
  onSelect,
  translate,
}: {
  option: (typeof OPTIONS)[number];
  active: boolean;
  onSelect: () => void;
  translate: (key: UiMessageKey) => string;
}) {
  return (
    <button
      type="button"
      aria-label={translate(option.nameKey)}
      aria-pressed={active}
      onClick={onSelect}
      className={`h-7 rounded px-2 text-[11px] font-semibold transition-[background-color,color] duration-200 ${
        active
          ? "bg-jade/15 text-jade"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
      }`}
    >
      {option.short}
    </button>
  );
}
