import { createHash } from 'node:crypto';
import {
  normalizeChapterWorldDelta,
  type ApprovedChapterProgress,
  type ChapterWorldDelta,
} from '@server/root/modules/story-workflow/ai-world-state.policy';
import {
  applyAuthorProjectionCorrections,
  groupAuthorProjectionCorrectionsByChapter,
} from '../../../../engine/lib/chapter-projection-corrections.cjs';
import type { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { chapterNumber } from '@server/root/modules/story-workflow/story-context-content.util';
import {
  isCurrentApprovedChapterManuscript,
  isCurrentSettledChapterManuscript,
} from '@server/root/modules/story-workflow/story-content-visibility.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';

export type ActiveDocuments = Awaited<
  ReturnType<StoryRecordsDataAccess['listActiveDocuments']>
>;
export type ActiveChapter = ActiveDocuments[number];
export type ActiveEntities = Awaited<
  ReturnType<StoryRecordsDataAccess['listActiveEntities']>
>;

export type ProvisionalChapterSource = {
  chapterNumber: number;
  documentId: string;
  versionId: string;
  branch: 'PUBLIC' | 'EDIT' | 'RAW';
  contentJson: Record<string, unknown> | null;
  /** Selected prose, not outline/planned state. Required to verify payoff. */
  contentMd?: string | null;
};

export type SettledChapterBase = Extract<
  ReturnType<typeof chapterWorldStateBeforeChapter>,
  { status: 'current' }
>;

/** Replay selected chapter deltas in memory; never write this state to Cloud. */
export function replayProvisionalChapterWorldState(
  sources: ProvisionalChapterSource[],
  targetChapter: number,
  characterProfiles: ActiveDocuments = [],
  settledBase?: SettledChapterBase,
) {
  const afterChapter = targetChapter - 1;
  if (afterChapter < 1) return { status: 'empty' as const, afterChapter: 0 };

  const byChapter = new Map<number, ProvisionalChapterSource[]>();
  for (const source of sources) {
    const rows = byChapter.get(source.chapterNumber) ?? [];
    rows.push(source);
    byChapter.set(source.chapterNumber, rows);
  }
  const sourceVersions: Array<{
    chapter: number;
    documentId: string;
    versionId: string;
    branch: ProvisionalChapterSource['branch'];
  }> = [];
  const baseChapter = settledBase?.afterChapter ?? 0;
  for (let chapter = 1; chapter <= baseChapter; chapter += 1) {
    const rows = byChapter.get(chapter) ?? [];
    if (
      rows.length !== 1 ||
      (chapter === baseChapter && rows[0].documentId !== settledBase?.chapterId)
    ) {
      return {
        status: 'unavailable' as const,
        afterChapter,
        firstUnavailableChapter: chapter,
        reason: 'SETTLED_BASE_SOURCE_MISMATCH',
        sourceVersions,
      };
    }
    sourceVersions.push({
      chapter,
      documentId: rows[0].documentId,
      versionId: rows[0].versionId,
      branch: rows[0].branch,
    });
  }
  let characters: Record<string, unknown>[] = settledBase?.characters ?? [];
  const worldChangeHistory: Array<{
    chapter: number;
    change: Record<string, unknown>;
  }> = [...(settledBase?.worldChangeHistory ?? [])];
  const threadHistory: Array<{
    chapter: number;
    thread: Record<string, unknown>;
  }> = [...(settledBase?.threadHistory ?? [])];
  let summary = settledBase?.summary ?? '';
  let recentWorldChanges: Record<string, unknown>[] =
    settledBase?.recentWorldChanges ?? [];
  let threads: Record<string, unknown>[] = settledBase?.threads ?? [];

  for (let chapter = baseChapter + 1; chapter <= afterChapter; chapter += 1) {
    const rows = byChapter.get(chapter) ?? [];
    const reason =
      rows.length === 0
        ? 'CHAPTER_SOURCE_MISSING'
        : rows.length > 1
          ? 'CHAPTER_SOURCE_AMBIGUOUS'
          : null;
    if (reason) {
      return {
        status: 'unavailable' as const,
        afterChapter,
        firstUnavailableChapter: chapter,
        reason,
        sourceVersions,
      };
    }
    const selected = rows[0];
    const delta = normalizeChapterWorldDelta(
      isJsonObject(selected.contentJson?.aiWorldDelta)
        ? selected.contentJson.aiWorldDelta
        : null,
    );
    if (!delta) {
      return {
        status: 'unavailable' as const,
        afterChapter,
        firstUnavailableChapter: chapter,
        reason: 'CHAPTER_WORLD_DELTA_MISSING',
        sourceVersions,
      };
    }
    const changedNames = new Set(
      delta.characters.map((character) => normalizeName(character.name)),
    );
    characters = mergeCharacterSnapshot(
      characters,
      chapter,
      delta,
      '',
      characterProfiles,
    ).map((row) => {
      const {
        syncedAt: _syncedAt,
        syncedThroughChapter: _syncedThroughChapter,
        stale: _stale,
        ...state
      } = row;
      void _syncedAt;
      void _syncedThroughChapter;
      void _stale;
      return changedNames.has(normalizeName(row.name))
        ? {
            ...state,
            sourceChapter: chapter,
            chapterVersionId: selected.versionId,
          }
        : state;
    });
    worldChangeHistory.push(
      ...delta.worldChanges.map((change) => ({ chapter, change })),
    );
    const evidencedThreads = delta.threads.map((thread) =>
      verifyThreadPayoffEvidence(
        thread,
        selected.contentMd,
        selected.versionId,
      ),
    );
    threadHistory.push(
      ...evidencedThreads.map((thread) => ({ chapter, thread })),
    );
    recentWorldChanges = delta.worldChanges;
    threads = evidencedThreads;
    summary = delta.summary;
    sourceVersions.push({
      chapter,
      documentId: selected.documentId,
      versionId: selected.versionId,
      branch: selected.branch,
    });
  }

  return {
    status: 'provisional' as const,
    afterChapter,
    chapterId: sourceVersions.at(-1)!.documentId,
    chapterVersionId: sourceVersions.at(-1)!.versionId,
    summary,
    characters,
    recentWorldChanges,
    threads,
    worldChangeHistory,
    threadHistory,
    sourceVersions,
    ...(settledBase
      ? {
          settledBase: {
            chapter: settledBase.afterChapter,
            documentId: settledBase.chapterId,
            versionId: settledBase.chapterVersionId,
          },
        }
      : {}),
  };
}

export function replayAuthorCorrectionsToCloudCheckpoint(
  checkpoint: Record<string, unknown> | null | undefined,
  corrections: Record<string, unknown> | null | undefined,
  documents: ActiveDocuments,
): Record<string, unknown> | null | undefined {
  if (!checkpoint || !Array.isArray(checkpoint.chapters)) return checkpoint;
  const approvedByChapter = new Map(
    settledChapterProgress(documents).map((row) => [row.chapter, row]),
  );
  const documentByVersion = new Map(
    documents.map((row) => [row.version.id, row]),
  );
  const profilePaths = new Map(
    documents
      .filter(
        ({ document }) => document.document_type === 'CHARACTER_REFERENCE',
      )
      .map(({ document }) => [
        document.id,
        textValue(document.metadata_json?.sourcePath),
      ]),
  );
  const correctionsByChapter = groupAuthorProjectionCorrectionsByChapter({
    revisions: Array.isArray(corrections?.revisions)
      ? corrections.revisions
      : [],
  });
  let downstreamStale = false;
  const chapters = objectArray(checkpoint.chapters)
    .sort(
      (left, right) => Number(left.chapter ?? 0) - Number(right.chapter ?? 0),
    )
    .map((point) => {
      const chapter = Number(point.chapter ?? 0);
      const approved = approvedByChapter.get(chapter);
      if (!approved) return point;
      const manuscript = documentByVersion.get(approved.versionId);
      const projections: Record<string, unknown>[] = objectArray(
        point.projections,
      ).map((projection) => ({
        ...projection,
        characterSourcePath:
          textValue(projection.characterSourcePath) ||
          profilePaths.get(textValue(projection.characterId)) ||
          '',
      }));
      const characters = Object.fromEntries(
        objectArray(point.characters)
          .filter((row) => textValue(row.name))
          .map(({ name, ...state }) => [String(name), state]),
      );
      const applied = applyAuthorProjectionCorrections({
        chapter,
        sourceHash: textValue(
          manuscript?.version.content_json?.timelineSourceHash,
        ),
        projections,
        characters,
        projectionStatus: textValue(point.projectionStatus) || 'missing',
        document: correctionsByChapter.get(chapter) ?? null,
      });
      const newlyApplied = applied.projections.some(
        (projection, index) =>
          Number(projection.correctionRevision ?? 0) >
          Number(projections[index]?.correctionRevision ?? 0),
      );
      const projectionStatus =
        downstreamStale && applied.projectionStatus === 'current'
          ? 'stale'
          : applied.projectionStatus;
      if (
        newlyApplied ||
        applied.unresolvedCorrections.length ||
        projectionStatus !== 'current'
      )
        downstreamStale = true;
      return {
        ...point,
        projections: applied.projections.map((projection) => ({
          ...projection,
          stale:
            projection.stale === true || (downstreamStale && !newlyApplied),
        })),
        characters: Object.entries(applied.characters).map(([name, state]) => ({
          name,
          ...state,
        })),
        projectionStatus,
        unresolvedCorrections: applied.unresolvedCorrections,
      };
    });
  return { ...checkpoint, chapters };
}

export function approvedChapterProgress(
  documents: ActiveDocuments,
): ApprovedChapterProgress[] {
  return documents
    .filter(({ document, version }) =>
      isCurrentApprovedChapterManuscript(document, version),
    )
    .map(({ document, version }) => ({
      chapter: chapterNumber(document.metadata_json),
      documentId: document.id,
      versionId: version.id,
      title: document.title,
      status: version.status,
      contentMd: version.content_md ?? '',
    }))
    .filter((row) => Number.isInteger(row.chapter) && row.chapter > 0);
}

export function settledChapterProgress(
  documents: ActiveDocuments,
): ApprovedChapterProgress[] {
  return documents
    .filter(({ document, version }) =>
      isCurrentSettledChapterManuscript(document, version),
    )
    .map(({ document, version }) => ({
      chapter: chapterNumber(document.metadata_json),
      documentId: document.id,
      versionId: version.id,
      title: document.title,
      status: version.status,
      contentMd: version.content_md ?? '',
    }))
    .filter((row) => Number.isInteger(row.chapter) && row.chapter > 0);
}

export function findApprovedChapter(
  documents: ActiveDocuments,
  chapterRef: string,
): ActiveChapter | null {
  const approvedChapters = documents.filter(({ document, version }) =>
    isCurrentApprovedChapterManuscript(document, version),
  );

  const exactMatch = approvedChapters.find(({ document }) => {
    const externalId = document.metadata_json?.externalId;
    return (
      document.id === chapterRef ||
      document.slug === chapterRef ||
      externalId === chapterRef
    );
  });
  if (exactMatch) return exactMatch;

  const requestedNumber = explicitChapterNumber(chapterRef);
  if (requestedNumber === null) return null;

  return (
    approvedChapters.find(
      ({ document }) =>
        chapterNumber(document.metadata_json) === requestedNumber,
    ) ?? null
  );
}

export function findSettledChapter(
  documents: ActiveDocuments,
  chapterRef: string,
): ActiveChapter | null {
  const settledChapters = documents.filter(({ document, version }) =>
    isCurrentSettledChapterManuscript(document, version),
  );
  const exactMatch = settledChapters.find(({ document }) => {
    const externalId = document.metadata_json?.externalId;
    return (
      document.id === chapterRef ||
      document.slug === chapterRef ||
      externalId === chapterRef
    );
  });
  if (exactMatch) return exactMatch;

  const requestedNumber = explicitChapterNumber(chapterRef);
  if (requestedNumber === null) return null;
  return (
    settledChapters.find(
      ({ document }) =>
        chapterNumber(document.metadata_json) === requestedNumber,
    ) ?? null
  );
}

export function requireWorldDelta(
  input: Record<string, unknown>,
): ChapterWorldDelta {
  const delta = normalizeChapterWorldDelta(input);
  if (!delta) {
    throw storyError(
      'AI_WORLD_DELTA_REQUIRED',
      'AI chapter work must include a world delta derived from the prose it produced',
      { authorDirectWritingBlocked: false },
    );
  }
  return delta;
}

export function priorCharacterSnapshot(
  checkpoint: Record<string, unknown> | null | undefined,
  currentCharacterState: Record<string, unknown> | null | undefined,
  chapter: number,
): Record<string, unknown>[] {
  const prior = objectArray(checkpoint?.chapters)
    .filter((row) => Number(row.chapter ?? 0) < chapter)
    .sort((a, b) => Number(b.chapter ?? 0) - Number(a.chapter ?? 0))
    .find((row) => Array.isArray(row.characters));
  if (prior) return objectArray(prior.characters);
  return chapter === 1 ? [] : objectArray(currentCharacterState?.characters);
}

export type KnownCharacterProjectionContext = {
  status: 'empty' | 'current' | 'unavailable';
  upToChapter: number;
  firstUnsettledChapter: number | null;
  characters: Array<{
    projectionId: string;
    characterId: string;
    name: string;
    sourceChapter: number;
    chapterId: string;
    chapterVersionId: string;
    stateAfterChapter: Record<string, unknown>;
    reviewStatus: string;
  }>;
};

/**
 * A chapter starts from the settled end-state of its immediate predecessor.
 * Never fall back to the latest global state (which may contain future chapters).
 * This snapshot is provenance for drafting, not a mutation of canonical world state.
 */
export function chapterWorldStateBeforeChapter(
  checkpoint: Record<string, unknown> | null | undefined,
  documents: ActiveDocuments,
  targetChapter: number,
) {
  if (targetChapter <= 1) return { status: 'empty' as const, afterChapter: 0 };
  const afterChapter = targetChapter - 1;
  const approved = settledChapterProgress(documents).filter(
    (row) => row.chapter === afterChapter,
  );
  if (approved.length !== 1) {
    return {
      status: 'unavailable' as const,
      afterChapter,
      reason: 'PREVIOUS_APPROVED_CHAPTER_MISSING_OR_AMBIGUOUS',
    };
  }
  const source = approved[0];
  const points = objectArray(checkpoint?.chapters).filter(
    (row) => Number(row.chapter) === afterChapter,
  );
  const point = points.length === 1 ? points[0] : null;
  if (
    !point ||
    point.chapterId !== source.documentId ||
    point.chapterVersionId !== source.versionId ||
    point.projectionStatus !== 'current'
  ) {
    return {
      status: 'unavailable' as const,
      afterChapter,
      reason: 'PREVIOUS_CHAPTER_STATE_NOT_SETTLED',
    };
  }
  const settledHistory = objectArray(checkpoint?.chapters)
    .filter(
      (row) =>
        Number(row.chapter) > 0 &&
        Number(row.chapter) <= afterChapter &&
        row.projectionStatus === 'current' &&
        settledChapterProgress(documents).some(
          (approvedRow) =>
            approvedRow.chapter === Number(row.chapter) &&
            approvedRow.documentId === row.chapterId,
        ),
    )
    .sort((a, b) => Number(a.chapter) - Number(b.chapter));
  return {
    status: 'current' as const,
    afterChapter,
    chapterId: source.documentId,
    chapterVersionId: textValue(point.chapterVersionId),
    summary: textValue(point.summary),
    characters: objectArray(point.characters),
    recentWorldChanges: objectArray(point.worldChanges),
    threads: objectArray(point.threads),
    worldChangeHistory: settledHistory.flatMap((row) =>
      objectArray(row.worldChanges).map((change) => ({
        chapter: Number(row.chapter),
        change,
      })),
    ),
    threadHistory: settledHistory.flatMap((row) =>
      objectArray(row.threads).map((thread) => ({
        chapter: Number(row.chapter),
        thread,
      })),
    ),
    snapshotKind: 'SETTLED_CHAPTER_END' as const,
  };
}

export function knownCharacterProjectionsBeforeChapter(
  checkpoint: Record<string, unknown> | null | undefined,
  documents: ActiveDocuments,
  targetChapter: number,
  preferredCharacterIds: string[] = [],
): KnownCharacterProjectionContext {
  const approved = settledChapterProgress(documents)
    .filter((row) => row.chapter < targetChapter)
    .sort((left, right) => left.chapter - right.chapter);
  const upToChapter = approved.at(-1)?.chapter ?? 0;
  if (!approved.length)
    return {
      status: 'empty',
      upToChapter: 0,
      firstUnsettledChapter: null,
      characters: [],
    };
  const points = new Map(
    objectArray(checkpoint?.chapters).map((row) => [
      Number(row.chapter ?? 0),
      row,
    ]),
  );
  const profileIds = new Set(
    documents
      .filter(
        ({ document }) => document.document_type === 'CHARACTER_REFERENCE',
      )
      .map(({ document }) => document.id),
  );
  const latestByCharacter = new Map<
    string,
    KnownCharacterProjectionContext['characters'][number]
  >();
  const unavailable = (chapter: number): KnownCharacterProjectionContext => ({
    status: 'unavailable',
    upToChapter,
    firstUnsettledChapter: chapter,
    characters: [],
  });

  for (const approvedChapter of approved) {
    const point = points.get(approvedChapter.chapter);
    const manuscript =
      documents.find(
        ({ document, version }) =>
          document.id === approvedChapter.documentId &&
          version.id === approvedChapter.versionId,
      )?.version.content_md ?? '';
    if (
      !point ||
      point.chapterId !== approvedChapter.documentId ||
      point.chapterVersionId !== approvedChapter.versionId ||
      point.projectionStatus !== 'current'
    ) {
      return unavailable(approvedChapter.chapter);
    }
    for (const projection of objectArray(point.projections)) {
      const characterId = textValue(projection.characterId);
      const stateAfterChapter = isJsonObject(projection.stateAfterChapter)
        ? projection.stateAfterChapter
        : null;
      const hasEvidence = objectArray(projection.evidence).some(
        (row) =>
          row.chapterVersionId === projection.chapterVersionId &&
          textValue(row.excerptOrRange).length > 0 &&
          (projection.chapterVersionId !== approvedChapter.versionId ||
            manuscript.includes(textValue(row.excerptOrRange))),
      );
      if (
        !characterId ||
        !profileIds.has(characterId) ||
        !stateAfterChapter ||
        !hasEvidence ||
        projection.stale === true ||
        !textValue(projection.chapterVersionId)
      ) {
        return unavailable(approvedChapter.chapter);
      }
      latestByCharacter.set(characterId, {
        projectionId: textValue(projection.id),
        characterId,
        name: textValue(projection.canonicalName) || textValue(projection.name),
        sourceChapter: approvedChapter.chapter,
        chapterId: approvedChapter.documentId,
        chapterVersionId: textValue(projection.chapterVersionId),
        stateAfterChapter,
        reviewStatus: textValue(projection.reviewStatus) || 'derived',
      });
    }
  }
  const preferred = new Set(preferredCharacterIds);
  const characters = [...latestByCharacter.values()]
    .sort(
      (left, right) =>
        Number(preferred.has(right.characterId)) -
          Number(preferred.has(left.characterId)) ||
        right.sourceChapter - left.sourceChapter ||
        left.name.localeCompare(right.name, 'vi'),
    )
    .slice(0, 12);
  return {
    status: 'current',
    upToChapter,
    firstUnsettledChapter: null,
    characters,
  };
}

export function mergeCharacterSnapshot(
  base: Record<string, unknown>[],
  chapter: number,
  delta: ChapterWorldDelta,
  now: string,
  characterProfiles: ActiveDocuments = [],
  characterEntities: ActiveEntities = [],
): Record<string, unknown>[] {
  const resolveProfile = characterProfileResolver(
    characterProfiles,
    characterEntities,
  );
  const keyFor = (row: Record<string, unknown>) =>
    textValue(row.characterId) ||
    resolveProfile(row.name)?.id ||
    `name:${normalizeName(row.name)}`;
  const byName = new Map(base.map((row) => [keyFor(row), { ...row }]));
  for (const character of delta.characters) {
    const {
      relevance: _relevance,
      evidence: _evidence,
      ...stateChange
    } = character;
    void _relevance;
    void _evidence;
    const resolved = resolveProfile(character.name);
    const key = resolved?.id || `name:${normalizeName(character.name)}`;
    if (!key) continue;
    const merged: Record<string, unknown> = {
      ...(byName.get(key) ?? {}),
      ...stateChange,
      ...(resolved ? { characterId: resolved.id } : {}),
      lastAppearance: chapter,
      syncedThroughChapter: chapter,
      syncedAt: now,
      stale: false,
    };
    delete merged.relevance;
    delete merged.evidence;
    if (!character.currentActivity) delete merged.currentActivity;
    byName.set(key, merged);
  }
  return [...byName.values()].filter((row) => normalizeName(row.name));
}

function characterProfileResolver(
  profiles: ActiveDocuments,
  entities: ActiveEntities = [],
) {
  const byName = new Map<
    string,
    Map<string, { canonicalName: string; sourcePath: string }>
  >();
  for (const { document, version } of profiles) {
    if (document.document_type !== 'CHARACTER_REFERENCE') continue;
    const metadata = isJsonObject(document.metadata_json)
      ? document.metadata_json
      : {};
    const content = isJsonObject(version.content_json)
      ? version.content_json
      : {};
    const aliases = [
      ...(Array.isArray(metadata.aliases) ? metadata.aliases : []),
      ...(Array.isArray(content.aliases) ? content.aliases : []),
    ];
    for (const value of [document.title, ...aliases]) {
      const key = normalizeName(value);
      if (!key) continue;
      const matches =
        byName.get(key) ??
        new Map<string, { canonicalName: string; sourcePath: string }>();
      matches.set(document.id, {
        canonicalName: document.title,
        sourcePath: textValue(metadata.sourcePath),
      });
      byName.set(key, matches);
    }
  }
  for (const { entity, version } of entities) {
    if (
      entity.entity_type !== 'CHARACTER' &&
      entity.entity_type !== 'CHARACTER_REFERENCE'
    )
      continue;
    const metadata = isJsonObject(entity.metadata_json)
      ? entity.metadata_json
      : {};
    const content = isJsonObject(version.data_json) ? version.data_json : {};
    const aliases = [
      ...(Array.isArray(metadata.aliases) ? metadata.aliases : []),
      ...(Array.isArray(content.aliases) ? content.aliases : []),
    ];
    for (const value of [entity.canonical_name, ...aliases]) {
      const key = normalizeName(value);
      if (!key) continue;
      const matches =
        byName.get(key) ??
        new Map<string, { canonicalName: string; sourcePath: string }>();
      matches.set(entity.id, {
        canonicalName: entity.canonical_name,
        sourcePath: textValue(metadata.sourcePath),
      });
      byName.set(key, matches);
    }
  }
  return (
    name: unknown,
  ): { id: string; canonicalName: string; sourcePath: string } | null => {
    const key = normalizeName(name);
    const matches =
      byName.get(key) ??
      (/^(.+)\s+\(đời hư\)$/iu.exec(textValue(name))
        ? byName.get(
            normalizeName(textValue(name).replace(/\s+\(đời hư\)$/iu, '')),
          )
        : undefined);
    if (matches?.size !== 1) return null;
    const [id, profile] = [...matches][0];
    return { id, ...profile };
  };
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function chapterEvidenceQuotes(
  character: ChapterWorldDelta['characters'][number],
  manuscript: string,
): string[] {
  const explicit = (character.evidence ?? []).map(textValue).filter(Boolean);
  if (explicit.length)
    return explicit.every((quote) => manuscript.includes(quote))
      ? explicit
      : [];
  if (character.relevance && character.relevance !== 'appears') return [];
  const name = textValue(character.name);
  if (name.length < 2) return [];
  const index = manuscript.indexOf(name);
  if (index < 0) return [];
  return [
    manuscript
      .slice(
        Math.max(0, index - 80),
        Math.min(manuscript.length, index + name.length + 80),
      )
      .trim(),
  ];
}

/**
 * A thread marked paid/resolved in worldDelta is a *claim*, not prose evidence.
 * Do not upgrade an outline intention or a bare status field to a payoff.
 * This is a derived read-only transformation; it does not change source RAW.
 */
export function verifyThreadPayoffEvidence(
  thread: Record<string, unknown>,
  selectedProse: string | null | undefined,
  chapterVersionId: string,
): Record<string, unknown> {
  const status = textValue(thread.status).toUpperCase();
  const terminal = new Set([
    'RESOLVED',
    'PAID',
    'PAID_OFF',
    'CLOSED',
    'SETTLED',
  ]);
  if (!terminal.has(status)) return { ...thread };
  const prose = selectedProse ?? '';
  const submitted = [
    ...(Array.isArray(thread.evidence) ? thread.evidence : [thread.evidence]),
    thread.payoffEvidence,
  ];
  const valid = submitted.some((source) => {
    if (typeof source === 'string')
      return source.trim().length > 0 && prose.includes(source.trim());
    if (!isJsonObject(source)) return false;
    const quote = textValue(source.excerptOrRange) || textValue(source.quote);
    const version = textValue(source.chapterVersionId);
    return (
      quote.length > 0 &&
      prose.includes(quote) &&
      (!version || version === chapterVersionId)
    );
  });
  return valid
    ? { ...thread, evidenceStatus: 'VERIFIED', chapterVersionId }
    : {
        ...thread,
        claimedStatus: thread.status,
        status: 'unverified',
        evidenceStatus: 'MISSING_PROSE_EVIDENCE',
        chapterVersionId,
      };
}

export function mergeChapterTimeline(
  current: Record<string, unknown> | null | undefined,
  chapterRow: ActiveChapter,
  chapter: number,
  delta: ChapterWorldDelta,
  settledCharacters: Record<string, unknown>[],
  source: 'GPT_BACKFILL' | 'AI_CHAPTER_APPROVAL',
  knowledgeVersion: string,
  now: string,
  characterProfiles: ActiveDocuments = [],
  projectId = '',
  characterEntities: ActiveEntities = [],
  invalidateDownstream = true,
): Record<string, unknown> {
  const points: Record<string, unknown>[] = objectArray(current?.chapters)
    .filter((row) => Number(row.chapter ?? 0) < chapter)
    .map((row): Record<string, unknown> => {
      const clean = { ...row };
      delete clean.timelineEvents;
      return { ...clean, isCurrent: false };
    });
  const downstream = objectArray(current?.chapters)
    .filter((row) => Number(row.chapter ?? 0) > chapter)
    .map((row): Record<string, unknown> => {
      const clean = { ...row };
      delete clean.timelineEvents;
      return invalidateDownstream
        ? {
            ...clean,
            isCurrent: false,
            projectionStatus: 'stale',
            invalidatedByAuthorRefresh: true,
            projections: objectArray(row.projections).map((projection) => ({
              ...projection,
              stale: true,
            })),
          }
        : clean;
    });
  const resolveProfile = characterProfileResolver(
    characterProfiles,
    characterEntities,
  );
  const manuscript = textValue(chapterRow.version.content_md);
  const settledById = new Map(
    settledCharacters.map((row) => [
      textValue(row.characterId) || resolveProfile(row.name)?.id,
      row,
    ]),
  );
  const prior = points.at(-1);
  const priorById = new Map(
    objectArray(prior?.characters).map((row) => [
      textValue(row.characterId) || resolveProfile(row.name)?.id,
      row,
    ]),
  );
  const projections: Record<string, unknown>[] = [];
  const unresolvedCharacters: string[] = [];
  const seen = new Set<string>();
  for (const character of delta.characters) {
    const resolved = resolveProfile(character.name);
    const quotes = chapterEvidenceQuotes(character, manuscript);
    if (!resolved || !quotes.length) {
      unresolvedCharacters.push(character.name);
      continue;
    }
    const characterId = resolved.id;
    if (seen.has(characterId)) continue;
    seen.add(characterId);
    const settled = settledById.get(characterId) ?? character;
    const stateAfterChapter = Object.fromEntries(
      Object.entries(settled).filter(
        ([key, value]) =>
          ![
            'name',
            'characterId',
            'lastAppearance',
            'syncedThroughChapter',
            'syncedAt',
            'stale',
            'relevance',
            'evidence',
          ].includes(key) &&
          value != null &&
          value !== '',
      ),
    );
    const previous = priorById.get(characterId) ?? {};
    const stableCharacterId = resolved.sourcePath
      ? createHash('sha256')
          .update(resolved.sourcePath)
          .digest('hex')
          .slice(0, 12)
      : characterId;
    projections.push({
      // ID matches the Local workspace form (chapter-NNNN::<profile-path hash>)
      // when the profile came from Local, so Local/Cloud sync keeps one
      // identity per (chapter, character) and never duplicates the node
      // (spec AT-09; see 'keeps a synced Local projection ID' spec test).
      id: resolved.sourcePath
        ? `chapter-${String(chapter).padStart(4, '0')}::${stableCharacterId}`
        : `${chapterRow.document.id}::${characterId}`,
      projectId,
      chapterId: chapterRow.document.id,
      characterId,
      chapterVersionId: chapterRow.version.id,
      name: character.name,
      canonicalName: resolved.canonicalName,
      ...(resolved.sourcePath
        ? { characterSourcePath: resolved.sourcePath }
        : {}),
      relevance: character.relevance ?? 'appears',
      stateAfterChapter,
      changedFields: Object.keys(stateAfterChapter).filter(
        (key) => stateAfterChapter[key] !== previous[key],
      ),
      evidence: quotes.map((quote) => ({
        sourceRef: chapterRow.document.id,
        chapterVersionId: chapterRow.version.id,
        excerptOrRange: quote,
      })),
      derivedFrom: 'settled_narrative_snapshot',
      reviewStatus: 'derived',
      stale: false,
    });
  }
  points.push({
    chapter,
    chapterId: chapterRow.document.id,
    title: chapterRow.document.title,
    sourceStatus: chapterRow.version.status.toLowerCase(),
    summary: delta.summary,
    characters: settledCharacters,
    projections,
    projectionIds: projections.map((row) => row.id),
    projectionStatus: unresolvedCharacters.length ? 'failed' : 'current',
    unresolvedCharacters,
    worldChanges: delta.worldChanges,
    threads: delta.threads.map((thread) =>
      verifyThreadPayoffEvidence(thread, manuscript, chapterRow.version.id),
    ),
    chapterVersionId: chapterRow.version.id,
    sourceHash: createHash('sha256').update(manuscript).digest('hex'),
    derivedFrom:
      source === 'AI_CHAPTER_APPROVAL'
        ? 'settled-ai-chapter-delta'
        : 'settled-ai-backfill',
    isCurrent: true,
    settledAt: now,
  });
  points.push(...downstream);
  points.sort((a, b) => Number(a.chapter ?? 0) - Number(b.chapter ?? 0));
  const latestChapter = Math.max(
    chapter,
    ...downstream.map((row) => Number(row.chapter ?? 0)),
  );
  for (const point of points)
    point.isCurrent = Number(point.chapter ?? 0) === latestChapter;
  return {
    schemaVersion: '2.0',
    generatedAt: now,
    sourceKnowledgeVersion: knowledgeVersion,
    latestChapter,
    currentChapter: latestChapter,
    settledThroughChapter: invalidateDownstream
      ? chapter
      : Math.max(chapter, Number(current?.settledThroughChapter ?? 0)),
    chapters: points,
  };
}

export function isJsonObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

// Spec ACTIVE_TIMELINE_CHARACTER_PROJECTION_CORE_VALUE.md §4:
// Character Projection is a real Story Graph node (kind 'character-projection'),
// projected from the versioned timeline checkpoint — never a second source of
// truth. The checkpoint stays the owner; this helper only derives nodes/edges
// from it, pinned to the timeline owner's generation when provided. It mirrors
// the Local engine helper (chapter-state-timeline.mjs) and the web overlay
// (chapter-projection-graph.ts): same node ids, edge kinds and status rules.

export type TimelineProjectionNode = {
  id: string;
  kind: 'character-projection';
  subtype: 'chapter-character-state';
  label: string;
  status: string;
  provenance: {
    source: 'chapter-state-timeline';
    chapterId: string | null;
    characterId: string;
    sourceFile: string | null;
  };
  data: Record<string, unknown>;
};

export type TimelineProjectionEdge = {
  id: string;
  kind: 'projection_at_chapter' | 'projection_of_character';
  from: string;
  to: string;
};

const PROJECTION_DERIVED_FROM: Record<string, string> = {
  'ai-projection': 'ai',
  ai: 'ai',
  'settled-narrative-snapshot': 'settled_narrative_snapshot',
  settled_narrative_snapshot: 'settled_narrative_snapshot',
  author: 'author',
  'carried-forward': 'ai',
  'planned-no-state': 'ai',
};

export function normalizeProjectionDerivedFrom(value: unknown): string {
  return PROJECTION_DERIVED_FROM[textValue(value)] ?? 'ai';
}

export function normalizeProjectionEvidence(
  evidence: unknown,
  sourceHash = '',
): Array<Record<string, unknown>> {
  if (!Array.isArray(evidence)) return [];
  return evidence.flatMap((row) => {
    if (isJsonObject(row)) {
      return [
        {
          ...(textValue(row.sourceRef)
            ? { sourceRef: textValue(row.sourceRef) }
            : {}),
          ...(textValue(row.chapterVersionId)
            ? { chapterVersionId: textValue(row.chapterVersionId) }
            : {}),
          ...(textValue(row.sourceHash ?? sourceHash)
            ? { sourceHash: textValue(row.sourceHash ?? sourceHash) }
            : {}),
          ...(textValue(row.excerptOrRange)
            ? { excerptOrRange: textValue(row.excerptOrRange) }
            : {}),
        },
      ];
    }
    const excerpt = textValue(row);
    if (!excerpt) return [];
    return [
      {
        ...(textValue(sourceHash) ? { sourceHash: textValue(sourceHash) } : {}),
        excerptOrRange: excerpt,
      },
    ];
  });
}

/** Stored projection ids are already the canonical node identity: the writer
 * keeps the Local workspace form (chapter-NNNN::<profile-path hash>) for
 * Local-synced profiles so Local/Cloud sync matches by id (spec AT-09), and
 * uses <chapterDocumentId>::<characterId> for Cloud-native profiles. */
export function projectTimelineProjectionNodes(
  points: Array<Record<string, unknown>>,
  options: {
    generation?: {
      timelineGeneratedAt?: string | null;
      sourceKnowledgeVersion?: string | null;
    } | null;
    profiles?: Array<{ id: string; sourceRef?: string }>;
  } = {},
): { nodes: TimelineProjectionNode[]; edges: TimelineProjectionEdge[] } {
  const nodes: TimelineProjectionNode[] = [];
  const edges: TimelineProjectionEdge[] = [];
  const seen = new Set<string>();
  for (const point of Array.isArray(points) ? points : []) {
    const chapter = Number(point?.chapter ?? 0);
    if (!Number.isInteger(chapter) || chapter <= 0) continue;
    if (textValue(point?.sourceStatus) === 'planned') continue;
    const projectionStatus = textValue(point?.projectionStatus ?? 'missing');
    const pointChapterId = textValue(point?.chapterId);
    const pointChapterVersionId = textValue(point?.chapterVersionId);
    for (const projection of objectArray(point?.projections)) {
      const characterId = textValue(projection.characterId);
      if (!projection.id || !characterId) continue;
      const id = `projection:${textValue(projection.id)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const chapterId = textValue(projection.chapterId) || pointChapterId;
      const stale =
        projection.stale === true ||
        !['current', 'partial'].includes(projectionStatus);
      const profile = (options.profiles ?? []).find(
        (row) =>
          row.id === characterId ||
          (textValue(projection.characterSourcePath) !== '' &&
            row.sourceRef === textValue(projection.characterSourcePath)),
      );
      const status = stale
        ? 'stale'
        : profile
          ? ['raw', 'edit'].includes(textValue(point?.sourceStatus))
            ? 'PROVISIONAL'
            : 'current'
          : 'broken-link';
      nodes.push({
        id,
        kind: 'character-projection',
        subtype: 'chapter-character-state',
        label: textValue(projection.name) || characterId,
        status,
        provenance: {
          source: 'chapter-state-timeline',
          chapterId: chapterId || null,
          characterId,
          sourceFile: textValue(projection.characterSourcePath) || null,
        },
        data: {
          chapter,
          characterId,
          chapterId: chapterId || null,
          chapterVersionId:
            textValue(projection.chapterVersionId) ||
            pointChapterVersionId ||
            null,
          sourceHash:
            textValue(projection.sourceHash ?? point?.sourceHash) || null,
          relevance: textValue(projection.relevance) || 'appears',
          stateAfterChapter: isJsonObject(projection.stateAfterChapter)
            ? projection.stateAfterChapter
            : {},
          changedFields: Array.isArray(projection.changedFields)
            ? projection.changedFields.filter(
                (value): value is string => typeof value === 'string',
              )
            : [],
          evidence: normalizeProjectionEvidence(
            projection.evidence,
            textValue(projection.sourceHash ?? point?.sourceHash),
          ),
          derivedFrom: normalizeProjectionDerivedFrom(projection.derivedFrom),
          reviewStatus: textValue(projection.reviewStatus) || 'derived',
          stale,
          ...(options.generation ? { generation: options.generation } : {}),
        },
      });
      edges.push({
        id: `${id}:chapter`,
        kind: 'projection_at_chapter',
        from: id,
        to: `chapter:${chapterId}`,
      });
      if (profile) {
        edges.push({
          id: `${id}:character`,
          kind: 'projection_of_character',
          from: id,
          to: `profile:${characterId}`,
        });
      }
    }
  }
  return { nodes, edges };
}

// Known-state lookup over materialized projection nodes (never creates any).
// Same semantics as knownCharacterProjectionsBeforeChapter, but reads graph
// nodes: newest chapter first, first non-stale node per character, evidence required.
export function latestProjectionNodesBeforeChapter(
  nodes: Array<Record<string, unknown>>,
  targetChapter: number,
  options: { characterIds?: string[]; limit?: number } = {},
): Array<Record<string, unknown>> {
  const rows = (Array.isArray(nodes) ? nodes : [])
    .filter(
      (node): node is Record<string, unknown> =>
        isJsonObject(node) && node.kind === 'character-projection',
    )
    .filter(
      (node) =>
        node.status !== 'stale' &&
        (node.data as Record<string, unknown> | undefined)?.stale !== true,
    )
    .filter((node) => {
      const evidence = (node.data as Record<string, unknown> | undefined)
        ?.evidence;
      return Array.isArray(evidence) && evidence.length > 0;
    })
    .filter(
      (node) =>
        Number((node.data as Record<string, unknown> | undefined)?.chapter) <
        Number(targetChapter),
    )
    .sort(
      (a, b) =>
        Number((b.data as Record<string, unknown> | undefined)?.chapter) -
        Number((a.data as Record<string, unknown> | undefined)?.chapter),
    );
  const seen = new Set<string>();
  const out: Array<Record<string, unknown>> = [];
  for (const node of rows) {
    const data = (node.data ?? {}) as Record<string, unknown>;
    const characterId = textValue(data.characterId);
    if (!characterId || seen.has(characterId)) continue;
    if (
      options.characterIds?.length &&
      !options.characterIds.includes(characterId)
    )
      continue;
    seen.add(characterId);
    out.push({
      nodeId: node.id,
      characterId,
      name: node.label,
      sourceChapter: Number(data.chapter),
      chapterId: data.chapterId ?? null,
      chapterVersionId: data.chapterVersionId ?? null,
      sourceHash: data.sourceHash ?? null,
      stateAfterChapter: data.stateAfterChapter ?? {},
      stale: false,
    });
    if (out.length >= Math.max(1, Number(options.limit) || 24)) break;
  }
  return out;
}

function explicitChapterNumber(chapterRef: string): number | null {
  const normalized = chapterRef.trim();
  const match = normalized.match(/^(?:chapter|chuong)?[-_\s]*(\d+)$/iu);
  if (!match) return null;

  const value = Number(match[1]);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function objectArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((row): row is Record<string, unknown> => isJsonObject(row))
    : [];
}

function normalizeName(value: unknown): string {
  return typeof value === 'string'
    ? value
        .normalize('NFKD')
        .toLocaleLowerCase('vi')
        .replace(/[\u0300-\u036f]/gu, '')
        .trim()
    : '';
}
