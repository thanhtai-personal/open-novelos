export const SUPPORTED_CHAPTER_LANGUAGES = [
  'vi',
  'en',
  'ko',
  'ja',
  'zh',
  'th',
] as const;

export type ChapterLanguage = (typeof SUPPORTED_CHAPTER_LANGUAGES)[number];

export const DEFAULT_CHAPTER_LANGUAGE: ChapterLanguage = 'vi';

export function normalizeChapterLanguage(value: unknown): ChapterLanguage {
  return typeof value === 'string' &&
    SUPPORTED_CHAPTER_LANGUAGES.includes(value as ChapterLanguage)
    ? (value as ChapterLanguage)
    : DEFAULT_CHAPTER_LANGUAGE;
}

export function isAiTranslatedLanguage(language: ChapterLanguage): boolean {
  return language !== DEFAULT_CHAPTER_LANGUAGE;
}

export function isMissingChapterTranslationsTableError(
  error: unknown,
): boolean {
  if (typeof error !== 'object' || error === null) return false;

  const row = error as Record<string, unknown>;
  const code = typeof row.code === 'string' ? row.code : '';
  const message = typeof row.message === 'string' ? row.message : '';

  return (
    code === 'PGRST205' ||
    (/chapter_translations/i.test(message) && /schema cache/i.test(message))
  );
}
