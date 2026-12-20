export const PAGE_SIZE_OPTIONS = Object.freeze([10, 20, 50]);

export function chapterNumberFromRecord(record) {
  const text = `${record?.title ?? ""} ${record?.sourceRef ?? ""}`;
  const matched = text.match(/(?:Chương|Chuong|chapter)[-_\s]*(\d+)/iu);
  return matched ? Number(matched[1]) : null;
}

export function sortChapterRecords(records, direction = "desc") {
  const multiplier = direction === "asc" ? 1 : -1;
  return records
    .map((record, index) => ({ record, index, chapter: chapterNumberFromRecord(record) }))
    .sort((left, right) => {
      if (left.chapter !== null && right.chapter !== null) {
        const chapterOrder = (left.chapter - right.chapter) * multiplier;
        return chapterOrder || left.index - right.index;
      }
      if (left.chapter !== null) return -1;
      if (right.chapter !== null) return 1;
      return left.index - right.index;
    })
    .map(({ record }) => record);
}

export function pagedItems(items, requestedPage, pageSize) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(1, requestedPage), pageCount);
  const start = (page - 1) * pageSize;
  return { page, pageCount, items: items.slice(start, start + pageSize) };
}
