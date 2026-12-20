import type { UiLanguage } from "@/shared/i18n/ui-language";
import { toIntlLocale } from "@/shared/i18n/locale-policy.mjs";

export function formatUiNumber(value: number | null | undefined, language: UiLanguage) {
  return value == null || Number.isNaN(value)
    ? "—"
    : new Intl.NumberFormat(toIntlLocale(language)).format(value);
}

export function formatUiCurrency(
  value: number | null | undefined,
  language: UiLanguage,
  currency = "VND",
) {
  return value == null || Number.isNaN(value)
    ? "—"
    : new Intl.NumberFormat(toIntlLocale(language), {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(value);
}

export function formatUiDecimal(
  value: number | null | undefined,
  language: UiLanguage,
  fractionDigits = 1,
) {
  return value == null || Number.isNaN(value)
    ? "—"
    : new Intl.NumberFormat(toIntlLocale(language), {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      }).format(value);
}

function parseUiDate(value: string | number | Date) {
  if (typeof value === "string") {
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (dateOnly) {
      return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    }
  }
  return new Date(value);
}

export function formatUiDate(value: string | number | Date | null | undefined, language: UiLanguage) {
  if (value == null || value === "") return "—";
  const date = parseUiDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(toIntlLocale(language), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatUiDateOnly(
  value: string | number | Date | null | undefined,
  language: UiLanguage,
) {
  if (value == null || value === "") return "—";
  const date = parseUiDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(toIntlLocale(language), {
    dateStyle: "medium",
  }).format(date);
}

export function formatUiRelativeDate(
  value: string | number | Date | null | undefined,
  language: UiLanguage,
  now: Date = new Date(),
) {
  if (value == null || value === "") return "—";
  const date = parseUiDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diffMs = date.getTime() - now.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const formatter = new Intl.RelativeTimeFormat(toIntlLocale(language), {
    numeric: "auto",
  });
  // Pick the unit after rounding so 23.6h reads "1 day ago", not "24 hours ago".
  const minutes = Math.round(diffMs / minute);
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(diffMs / hour);
  if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
  const days = Math.round(diffMs / day);
  if (Math.abs(days) < 30) return formatter.format(days, "day");
  return formatUiDateOnly(date, language);
}
