import { chapterNodeId } from './story-graph-runtime.mjs';

function ids(values) {
  return [...new Set(values.map((value) => String(value ?? '').trim()).filter(Boolean))];
}

/** Project the current chapter-list draft into planned graph cards. */
export function chapterGraphCardsFromRegistry(sourceCards = [], draftRows = null) {
  if (!Array.isArray(draftRows)) return sourceCards;

  const sourceByChapter = new Map(sourceCards.map((card) => [Number(card.chapter), card]));
  const chapters = new Set();
  return draftRows.map((row) => {
    const chapter = Number(row?.chapter);
    if (!Number.isInteger(chapter) || chapter < 1 || !String(row?.title ?? '').trim()) {
      throw new Error('CHAPTER_REGISTRY_INVALID: chapter and title are required for graph projection.');
    }
    if (chapters.has(chapter)) throw new Error(`CHAPTER_REGISTRY_INVALID: duplicate chapter ${chapter}.`);
    chapters.add(chapter);

    const source = sourceByChapter.get(chapter);
    const sameSource = source && row.sourcePath && row.sourcePath === source.file;
    const outlineNodeIds = Array.isArray(row.outlineNodeIds)
      ? ids(row.outlineNodeIds)
      : sameSource && Array.isArray(source.outlineNodeIds)
        ? ids(source.outlineNodeIds)
        : [];
    return {
      chapter,
      title: String(row.title).trim(),
      summary: String(row.summary ?? '').trim(),
      plot: String(row.summary ?? '').trim(),
      pov: String(row.pov ?? '').trim(),
      ending: String(row.ending ?? '').trim(),
      constraints: String(row.constraints ?? '').trim(),
      outlineNodeIds,
      file: '.novelos/plans/chapter-list/draft.json',
      line: 1,
      sourceKind: 'draft-chapter-registry',
    };
  }).sort((left, right) => left.chapter - right.chapter);
}

export function missingChapterGraphBindings(graph, chapter, outlineNodeIds = []) {
  const id = chapterNodeId(chapter);
  if (!(graph?.nodes ?? []).some((node) => node.id === id && node.kind === 'chapter')) {
    return [id];
  }
  return ids(outlineNodeIds).filter((outlineId) => !(graph?.edges ?? []).some((edge) =>
    edge.kind === 'chapter_candidate_outline' && edge.from === id && edge.to === outlineId));
}
