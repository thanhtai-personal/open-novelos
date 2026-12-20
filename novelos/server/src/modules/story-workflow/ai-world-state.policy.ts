export type ApprovedChapterProgress = {
  chapter: number;
  documentId: string;
  versionId: string;
  title: string;
  status: string;
  contentMd?: string | null;
};

export type AiWorldStateConvergence = {
  latestApprovedChapter: number | null;
  settledThroughChapter: number;
  converged: boolean;
  firstUnsettledChapter: number | null;
  unsettledApprovedChapters: number[];
};

export type ChapterWorldDelta = {
  summary: string;
  characters: Array<{
    name: string;
    relevance?:
      | 'appears'
      | 'state_changed_off_page'
      | 'plot_relevant_reference';
    evidence?: string[];
    cultivation?: string;
    location?: string;
    condition?: string;
    currentActivity?: string;
    goal?: string;
    stateSummary?: string;
    relationships?: string[];
    knownSecrets?: string[];
  }>;
  worldChanges: Array<Record<string, unknown>>;
  threads: Array<Record<string, unknown>>;
};

export function deriveAiWorldStateConvergence(
  chapters: ApprovedChapterProgress[],
  checkpoint: Record<string, unknown> | null | undefined,
): AiWorldStateConvergence {
  const approved = [...chapters]
    .filter((row) => Number.isInteger(row.chapter) && row.chapter > 0)
    .sort((a, b) => a.chapter - b.chapter);
  const checkpointPoints = new Map(
    objectArray(checkpoint?.chapters)
      .map((row) => [Number(row.chapter ?? 0), row] as const)
      .filter(([chapter]) => Number.isInteger(chapter) && chapter > 0),
  );
  const unsettledApprovedChapters = approved
    .filter((row) => {
      const point = checkpointPoints.get(row.chapter);
      if (!point) return true;
      const checkpointVersion =
        text(point.chapterVersionId) || text(point.proseVersionId);
      const projectionStatus = text(point.projectionStatus).toLowerCase();
      const projections = objectArray(point.projections);
      const invalidProjection = projections.some((projection) => {
        const evidence = objectArray(projection.evidence);
        return (
          projection.stale === true ||
          text(projection.chapterVersionId) !== row.versionId ||
          !evidence.some((item) => {
            const excerpt = text(item.excerptOrRange);
            return (
              text(item.chapterVersionId) === row.versionId &&
              excerpt.length > 0 &&
              (typeof row.contentMd !== 'string' ||
                row.contentMd.includes(excerpt))
            );
          })
        );
      });
      // A chapter number alone is not evidence that the current prose was
      // incorporated. Version and projection evidence must both be current.
      return (
        checkpointVersion !== row.versionId ||
        projectionStatus !== 'current' ||
        invalidProjection
      );
    })
    .map((row) => row.chapter);
  const firstUnsettledChapter = unsettledApprovedChapters[0] ?? null;
  const settledBeforeGap = approved.filter(
    (row) =>
      !unsettledApprovedChapters.includes(row.chapter) &&
      (firstUnsettledChapter === null || row.chapter < firstUnsettledChapter),
  );
  const settledThroughChapter = settledBeforeGap.length
    ? Math.max(...settledBeforeGap.map((row) => row.chapter))
    : 0;
  const latestApprovedChapter = approved.length
    ? approved[approved.length - 1].chapter
    : null;
  return {
    latestApprovedChapter,
    settledThroughChapter,
    converged: unsettledApprovedChapters.length === 0,
    firstUnsettledChapter,
    unsettledApprovedChapters,
  };
}

export function normalizeChapterWorldDelta(
  input: Record<string, unknown> | null | undefined,
): ChapterWorldDelta | null {
  if (!input) return null;
  const summary = text(input.summary);
  if (!summary) return null;
  const characters = objectArray(input.characters)
    .map((row) => ({
      name: text(row.name),
      ...([
        'appears',
        'state_changed_off_page',
        'plot_relevant_reference',
      ].includes(text(row.relevance))
        ? {
            relevance: text(row.relevance) as
              | 'appears'
              | 'state_changed_off_page'
              | 'plot_relevant_reference',
          }
        : {}),
      ...(stringArray(row.evidence).length
        ? { evidence: stringArray(row.evidence).slice(0, 12) }
        : {}),
      ...(text(row.cultivation) ? { cultivation: text(row.cultivation) } : {}),
      ...(text(row.location) ? { location: text(row.location) } : {}),
      ...(text(row.condition) ? { condition: text(row.condition) } : {}),
      ...(text(row.currentActivity)
        ? { currentActivity: text(row.currentActivity) }
        : {}),
      ...(text(row.goal) ? { goal: text(row.goal) } : {}),
      ...(text(row.stateSummary)
        ? { stateSummary: text(row.stateSummary) }
        : {}),
      ...(stringArray(row.relationships).length
        ? { relationships: stringArray(row.relationships) }
        : {}),
      ...(stringArray(row.knownSecrets).length
        ? { knownSecrets: stringArray(row.knownSecrets) }
        : {}),
    }))
    .filter((row) => row.name)
    .slice(0, 120);
  return {
    summary: summary.slice(0, 6000),
    characters,
    worldChanges: objectArray(input.worldChanges).slice(0, 120),
    threads: objectArray(input.threads).slice(0, 120),
  };
}

export type ChapterWorldDeltaEvidenceIssue = {
  field: string;
  character: string;
  excerpt: string;
};

/** Evidence is advisory when absent, but any supplied quote must be true. */
export function chapterWorldDeltaEvidenceIssues(
  delta: ChapterWorldDelta,
  finalProse: string,
): ChapterWorldDeltaEvidenceIssue[] {
  return delta.characters.flatMap((character, characterIndex) =>
    (character.evidence ?? [])
      .filter((quote) => !finalProse.includes(quote))
      .map((quote) => ({
        field: `worldDelta.characters[${characterIndex}].evidence`,
        character: character.name,
        excerpt: quote.slice(0, 120),
      })),
  );
}

function objectArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && !Array.isArray(item),
      )
    : [];
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .map((item) => text(item))
        .filter(Boolean)
        .slice(0, 80)
    : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
