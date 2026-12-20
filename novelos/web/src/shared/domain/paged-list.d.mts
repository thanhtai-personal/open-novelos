export const PAGE_SIZE_OPTIONS: readonly [10, 20, 50];

export function chapterNumberFromRecord(
  record: unknown,
): number | null;

export function sortChapterRecords<T>(
  records: readonly T[],
  direction?: "asc" | "desc",
): T[];

export function pagedItems<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number,
): {
  page: number;
  pageCount: number;
  items: T[];
};
