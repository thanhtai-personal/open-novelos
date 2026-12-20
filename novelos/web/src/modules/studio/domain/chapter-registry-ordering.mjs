function chapterNumber(row) {
  const value = Number(row?.chapter);
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

export function compareChapterRegistryRows(left, right) {
  return chapterNumber(left) - chapterNumber(right);
}

export function orderChapterRegistryRows(rows) {
  return [...(rows ?? [])].sort(compareChapterRegistryRows);
}

export function nextChapterRegistryNumber(rows) {
  const chapters = (rows ?? [])
    .map((row) => Number(row?.chapter))
    .filter((chapter) => Number.isFinite(chapter) && chapter > 0);
  return Math.max(0, ...chapters) + 1;
}
