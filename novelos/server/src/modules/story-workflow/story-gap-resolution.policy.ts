export type StoryGapOwnerReference = {
  kind: 'DOCUMENT' | 'ENTITY';
  id: string;
  sourcePath?: string;
  label?: string;
};

export type StoryGapResolutionInput = {
  query: string;
  missingItems: string[];
  candidateSources?: StoryGapOwnerReference[];
  staleSources?: StoryGapOwnerReference[];
  conflicts?: Array<{ id: string; label: string }>;
  searchCompleted?: boolean;
  suitableOwnerFound?: boolean;
  authorIntentQuestion?: string;
};

export type StoryGapResolution = {
  type:
    | 'RETRIEVABLE_GAP'
    | 'AUTHOR_INTENT_GAP'
    | 'NEW_CANON_GAP'
    | 'CONFLICT_GAP'
    | 'STALE_SOURCE_GAP';
  canAutoRetrieve: boolean;
  requiresAuthorChoice: boolean;
  suggestedQuestion: string | null;
  suggestedOperations: Array<Record<string, unknown>>;
};

export function classifyStoryGap(
  input: StoryGapResolutionInput,
): StoryGapResolution {
  const missingItems = uniqueText(input.missingItems, 12, 300);
  const staleSources = normalizeSources(input.staleSources);
  if (staleSources.length) {
    return {
      type: 'STALE_SOURCE_GAP',
      canAutoRetrieve: true,
      requiresAuthorChoice: false,
      suggestedQuestion: null,
      suggestedOperations: staleSources.map((source) => readOperation(source)),
    };
  }

  const conflicts = normalizeConflicts(input.conflicts);
  if (conflicts.length > 1) {
    return {
      type: 'CONFLICT_GAP',
      canAutoRetrieve: false,
      requiresAuthorChoice: true,
      suggestedQuestion: `Canon sources disagree about ${missingItems.join(', ') || 'this story fact'}: ${conflicts.map((owner) => owner.label).join(' / ')}. Which source should govern this outline?`,
      suggestedOperations: [],
    };
  }

  const candidates = normalizeSources(input.candidateSources);
  if (candidates.length) {
    return {
      type: 'RETRIEVABLE_GAP',
      canAutoRetrieve: true,
      requiresAuthorChoice: false,
      suggestedQuestion: null,
      suggestedOperations: candidates.map((source) => readOperation(source)),
    };
  }

  if (input.searchCompleted === true && input.suitableOwnerFound === false) {
    return {
      type: 'NEW_CANON_GAP',
      canAutoRetrieve: false,
      requiresAuthorChoice: true,
      suggestedQuestion: `NovelOS could not find a current canon owner for ${missingItems.join(', ') || input.query.trim()}. Should I prepare a small canon proposal for review, or is there an existing source I should read?`,
      suggestedOperations: [
        {
          type: 'createCanonDocumentProposal',
          missingItems,
        },
      ],
    };
  }

  const authorIntentQuestion = boundedText(input.authorIntentQuestion, 1200);
  if (authorIntentQuestion) {
    return {
      type: 'AUTHOR_INTENT_GAP',
      canAutoRetrieve: false,
      requiresAuthorChoice: true,
      suggestedQuestion: authorIntentQuestion,
      suggestedOperations: [],
    };
  }

  return {
    type: 'RETRIEVABLE_GAP',
    canAutoRetrieve: true,
    requiresAuthorChoice: false,
    suggestedQuestion: null,
    suggestedOperations: [
      {
        type: 'searchStoryKnowledge',
        query: boundedText(input.query, 1000),
      },
    ],
  };
}

function normalizeSources(value: unknown): StoryGapOwnerReference[] {
  if (!Array.isArray(value)) return [];
  const result: StoryGapOwnerReference[] = [];
  const seen = new Set<string>();
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate))
      continue;
    const row = candidate as Record<string, unknown>;
    const kind =
      row.kind === 'DOCUMENT' || row.kind === 'ENTITY' ? row.kind : null;
    const id = boundedText(row.id, 1000);
    if (!kind || !id) continue;
    const identity = `${kind}:${id}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    result.push({
      kind,
      id,
      ...(boundedText(row.sourcePath, 1000)
        ? { sourcePath: boundedText(row.sourcePath, 1000) }
        : {}),
      ...(boundedText(row.label, 300)
        ? { label: boundedText(row.label, 300) }
        : {}),
    });
    if (result.length >= 30) break;
  }
  return result;
}

function normalizeConflicts(
  value: unknown,
): Array<{ id: string; label: string }> {
  if (!Array.isArray(value)) return [];
  const result: Array<{ id: string; label: string }> = [];
  const seen = new Set<string>();
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate))
      continue;
    const row = candidate as Record<string, unknown>;
    const id = boundedText(row.id, 1000);
    const label = boundedText(row.label, 300);
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, label });
    if (result.length >= 10) break;
  }
  return result;
}

function readOperation(
  source: StoryGapOwnerReference,
): Record<string, unknown> {
  return source.kind === 'ENTITY'
    ? { type: 'getStoryEntity', entityId: source.id }
    : { type: 'getStoryDocument', documentId: source.id };
}

function uniqueText(
  value: unknown,
  limit: number,
  maxLength: number,
): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.flatMap((row) => {
        const text = boundedText(row, maxLength);
        return text ? [text] : [];
      }),
    ),
  ].slice(0, limit);
}

function boundedText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}
