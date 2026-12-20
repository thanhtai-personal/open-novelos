export type SupportedUiLanguage = "vi" | "en" | "zh" | "ko" | "ja";

export const SUPPORTED_UI_LANGUAGES: readonly SupportedUiLanguage[];
export const DEFAULT_UI_LANGUAGE: SupportedUiLanguage;
export const UI_INTL_LOCALES: Readonly<Record<SupportedUiLanguage, string>>;
export function isUiLanguage(value: unknown): value is SupportedUiLanguage;
export function normalizeUiLanguage(value: unknown): SupportedUiLanguage;
export function detectSystemUiLanguage(locales?: readonly unknown[]): SupportedUiLanguage;
export function toIntlLocale(language: SupportedUiLanguage): string;
