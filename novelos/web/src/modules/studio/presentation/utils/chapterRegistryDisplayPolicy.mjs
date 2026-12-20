import { orderChapterRegistryRows } from "../../domain/chapter-registry-ordering.mjs";

export function resolveChapterRegistryDisplayMode(view, requestedMode) {
  if (!view?.draftSourceChanged) return 'draft';
  return requestedMode === 'draft' ? 'draft' : 'source';
}

export function chapterRegistryRowsForMode(view, mode) {
  const rows = mode === 'source' ? (view?.sourceRows ?? []) : (view?.draftRows ?? []);
  return orderChapterRegistryRows(rows);
}
