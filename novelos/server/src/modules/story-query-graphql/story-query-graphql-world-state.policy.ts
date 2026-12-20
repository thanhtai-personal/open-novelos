/**
 * Small read-only summary of the existing evidence-backed chapter convergence.
 * In particular, a settled project checkpoint is not proof that a specific
 * predecessor and its character projections match the selected manuscript.
 *
 * Do not expose the full previousChapterWorldState/provisional content here:
 * those objects contain plot and character details outside the GraphQL budget.
 */
type RecordValue = Record<string, unknown>;
const asRecord = (value: unknown): RecordValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordValue)
    : {};

export function projectVerifiedWorldState(
  progress: unknown,
  chapterNumber: number,
) {
  if (
    !Number.isInteger(chapterNumber) ||
    chapterNumber < 1 ||
    chapterNumber > 10000
  )
    throw new Error('GRAPHQL_QUERY_NOT_ALLOWED');
  if (chapterNumber === 1) {
    return {
      chapterNumber,
      status: 'EMPTY',
      settledThroughChapter: 0,
      source: 'NO_PREDECESSOR',
      warnings: [] as string[],
    };
  }

  const data = asRecord(progress);
  const predecessor = asRecord(data.previousChapterWorldState);
  const characters = asRecord(data.knownCharacterStates);
  const provisional = asRecord(data.provisionalChapterWorldState);
  const beforeChapter = chapterNumber - 1;
  const rawThrough = data.settledThroughChapter;
  const settledThroughChapter =
    typeof rawThrough === 'number' &&
    Number.isSafeInteger(rawThrough) &&
    rawThrough > 0
      ? Math.min(rawThrough, beforeChapter)
      : 0;

  // A global "converged:false" may reflect a future chapter, so evaluate
  // the settled prefix for the *selected* predecessor, not all later chapters.
  const current =
    predecessor.status === 'current' &&
    characters.status === 'current' &&
    settledThroughChapter === beforeChapter;
  const hasProvisionalSources =
    Array.isArray(provisional.sourceVersions) &&
    provisional.sourceVersions.length > 0 &&
    provisional.sourceVersions.every((entry: unknown) => {
      const item = asRecord(entry);
      return typeof item.versionId === 'string' && item.versionId.length > 0;
    });
  const availableProvisional =
    !current &&
    provisional.status === 'provisional' &&
    provisional.afterChapter === beforeChapter &&
    hasProvisionalSources;

  const status = current
    ? 'CURRENT'
    : availableProvisional
      ? 'PROVISIONAL'
      : 'UNAVAILABLE';
  const warnings: string[] = [];
  if (predecessor.status !== 'current')
    warnings.push('PREDECESSOR_NOT_SETTLED');
  if (characters.status !== 'current')
    warnings.push('CHARACTER_PROJECTIONS_UNVERIFIED');
  if (settledThroughChapter < beforeChapter)
    warnings.push('SETTLED_PREFIX_INCOMPLETE');
  if (availableProvisional) warnings.push('PROVISIONAL_WORLD_STATE');
  if (status === 'UNAVAILABLE') warnings.push('WORLD_STATE_UNAVAILABLE');

  return {
    chapterNumber,
    status,
    settledThroughChapter,
    source: current
      ? 'SETTLED_CHAPTER_END'
      : availableProvisional
        ? 'PROVISIONAL_REPLAY'
        : 'NONE',
    warnings: warnings.slice(0, 5),
  };
}
