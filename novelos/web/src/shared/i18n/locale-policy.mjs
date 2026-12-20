export const SUPPORTED_UI_LANGUAGES = ["vi", "en", "zh", "ko", "ja"];
export const DEFAULT_UI_LANGUAGE = "vi";
export const UI_INTL_LOCALES = {
  vi: "vi-VN",
  en: "en-US",
  zh: "zh-CN",
  ko: "ko-KR",
  ja: "ja-JP",
};

export function isUiLanguage(value) {
  return SUPPORTED_UI_LANGUAGES.includes(value);
}

export function normalizeUiLanguage(value) {
  if (isUiLanguage(value)) return value;
  const base = typeof value === "string" ? value.trim().toLowerCase().split(/[-_]/u)[0] : "";
  return isUiLanguage(base) ? base : DEFAULT_UI_LANGUAGE;
}

export function detectSystemUiLanguage(locales = []) {
  for (const locale of locales) {
    const base = typeof locale === "string" ? locale.trim().toLowerCase().split(/[-_]/u)[0] : "";
    if (isUiLanguage(base)) return base;
  }
  return DEFAULT_UI_LANGUAGE;
}

export function toIntlLocale(language) {
  return UI_INTL_LOCALES[language] ?? UI_INTL_LOCALES[DEFAULT_UI_LANGUAGE];
}
