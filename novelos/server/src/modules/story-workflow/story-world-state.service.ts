import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import { applyAuthorProjectionCorrections } from '../../../../engine/lib/chapter-projection-corrections.cjs';
import {
  deriveAiWorldStateConvergence,
  normalizeChapterWorldDelta,
  type ChapterWorldDelta,
} from '@server/root/modules/story-workflow/ai-world-state.policy';
import type { SettleChapterWorldStateDto } from '@server/root/modules/story-workflow/dto/settle-chapter-world-state.dto';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { StoryWorldStateDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-world-state.data-access';
import {
  formatKnowledgeVersion,
  parseKnowledgeVersion,
} from '@server/root/modules/story-workflow/knowledge-version.util';
import type { AuthorAutomationPrincipal } from '@server/root/modules/story-workflow/author-automation-principal';
import { chapterNumber } from '@server/root/modules/story-workflow/story-context-content.util';
import {
  isCurrentSettledChapterManuscript,
  storyChapterNumber,
} from '@server/root/modules/story-workflow/story-content-visibility.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  findSettledChapter,
  isJsonObject,
  mergeChapterTimeline,
  knownCharacterProjectionsBeforeChapter,
  chapterWorldStateBeforeChapter,
  mergeCharacterSnapshot,
  priorCharacterSnapshot,
  replayAuthorCorrectionsToCloudCheckpoint,
  replayProvisionalChapterWorldState,
  requireWorldDelta,
  settledChapterProgress,
  type ActiveChapter,
  type ActiveDocuments,
  type ProvisionalChapterSource,
} from '@server/root/modules/story-workflow/story-world-state-projection.util';

function withoutLegacyTimelineEvents(
  row: Record<string, unknown>,
): Record<string, unknown> {
  const clean = { ...row };
  delete clean.timelineEvents;
  return clean;
}

@Injectable()
export class StoryWorldStateService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly records: StoryRecordsDataAccess,
    private readonly state: StoryWorldStateDataAccess,
  ) {}

  /**
   * Store RAW/EDIT-derived projections separately from the settled checkpoint.
   * It is safe to retry the same source version; no canonical World State changes.
   * Unresolved character identities/evidence remain visible as diagnostics.
   */
  async captureProvisionalChapter(input: {
    projectId: string;
    authorId: string;
    chapter: number;
    versionId: string;
  }): Promise<{
    status: 'current' | 'partial' | 'unresolved' | 'missing' | 'unchanged';
    unresolvedCharacters?: string[];
  }> {
    const [documents, entities] = await Promise.all([
      this.records.listActiveDocuments(input.projectId, {
        documentTypes: ['CHARACTER_REFERENCE'],
      }),
      this.records.listActiveEntities(input.projectId, undefined, undefined, [
        'CHARACTER',
        'CHARACTER_REFERENCE',
      ]),
    ]);
    const owners = await this.records.findChapterOwners(
      input.projectId,
      input.chapter,
    );
    if (owners.length !== 1) return { status: 'missing' };
    const source = await this.records.getCreativeChapter(
      input.projectId,
      owners[0].id,
    );
    if (source?.version.id !== input.versionId) return { status: 'missing' };
    if (!source || !['RAW', 'EDIT'].includes(source.version.version_kind))
      return { status: 'missing' };

    const delta = normalizeChapterWorldDelta(
      isJsonObject(source.version.content_json?.aiWorldDelta)
        ? source.version.content_json.aiWorldDelta
        : null,
    );
    const existing = await this.state.get(
      input.projectId,
      'PROVISIONAL_CHAPTER_STATE_TIMELINE',
    );
    const checkpoint = existing?.contentJson;
    const sourceHash = createHash('sha256')
      .update(source.version.content_md ?? '')
      .digest('hex');
    const checkpointWithoutLegacyEvents = { ...(checkpoint ?? {}) };
    delete checkpointWithoutLegacyEvents.timelineEvents;
    if (!delta) {
      const points = Array.isArray(checkpoint?.chapters)
        ? checkpoint.chapters.filter(isJsonObject)
        : [];
      const previous = points.find(
        (row) => Number(row.chapter) === input.chapter,
      );
      const hasLegacyEventData =
        Object.prototype.hasOwnProperty.call(
          checkpoint ?? {},
          'timelineEvents',
        ) ||
        points.some((row) =>
          Object.prototype.hasOwnProperty.call(row, 'timelineEvents'),
        );
      const alreadyMissing =
        previous?.chapterVersionId === input.versionId &&
        previous?.sourceHash === sourceHash &&
        previous?.projectionStatus === 'missing';
      if (alreadyMissing && !hasLegacyEventData) return { status: 'unchanged' };
      const chapters = [
        ...points
          .filter((row) => Number(row.chapter) < input.chapter)
          .map(withoutLegacyTimelineEvents),
        {
          chapter: input.chapter,
          chapterId: source.document.id,
          chapterVersionId: source.version.id,
          title: source.document.title,
          sourceStatus: source.version.status.toLowerCase(),
          sourceBranch: source.version.version_kind,
          sourceHash,
          projectionStatus: 'missing',
          projections: [],
          unresolvedCharacters: [],
          provisional: true,
        },
        ...points
          .filter((row) => Number(row.chapter) > input.chapter)
          .map((row) => ({
            ...withoutLegacyTimelineEvents(row),
            projectionStatus: 'stale',
            projections: Array.isArray(row.projections)
              ? row.projections.filter(isJsonObject).map((projection) => ({
                  ...projection,
                  stale: true,
                }))
              : [],
          })),
      ];
      await this.state.upsert({
        projectId: input.projectId,
        authorId: input.authorId,
        subtype: 'PROVISIONAL_CHAPTER_STATE_TIMELINE',
        title: 'NovelOS Provisional Chapter State Timeline',
        sourceRef:
          '.novelos/state/timeline/provisional-chapter-state-timeline.json',
        contentMd: `Provisional projection missing for Chapter ${input.chapter}.`,
        contentJson: {
          ...checkpointWithoutLegacyEvents,
          schemaVersion: '2.0',
          generatedAt: new Date().toISOString(),
          chapters,
          latestChapter: Math.max(
            ...chapters.map((row) =>
              Number('chapter' in row ? row.chapter : 0),
            ),
          ),
          settledThroughChapter: null,
          sourceBranch: 'PROVISIONAL',
        },
      });
      return { status: 'missing' };
    }
    const point = Array.isArray(checkpoint?.chapters)
      ? checkpoint.chapters.find(
          (row) => isJsonObject(row) && Number(row.chapter) === input.chapter,
        )
      : null;
    const preceding = Array.isArray(checkpoint?.chapters)
      ? checkpoint.chapters
          .filter(
            (row): row is Record<string, unknown> =>
              isJsonObject(row) && Number(row.chapter) < input.chapter,
          )
          .sort((a, b) => Number(b.chapter) - Number(a.chapter))[0]
      : null;
    const previousCharacters =
      preceding && Array.isArray(preceding.characters)
        ? preceding.characters.filter(isJsonObject)
        : [];
    const characters = mergeCharacterSnapshot(
      previousCharacters,
      input.chapter,
      delta,
      new Date().toISOString(),
      documents,
      entities,
    );
    const updated = mergeChapterTimeline(
      checkpoint,
      source,
      input.chapter,
      delta,
      characters,
      'GPT_BACKFILL',
      'provisional',
      new Date().toISOString(),
      documents,
      input.projectId,
      entities,
    );
    const chapters = (updated.chapters as Record<string, unknown>[]).map(
      (row) => {
        const cleanRow = withoutLegacyTimelineEvents(row);
        if (Number(cleanRow.chapter) !== input.chapter)
          return Number(cleanRow.chapter) > input.chapter
            ? {
                ...cleanRow,
              }
            : cleanRow;
        const unresolvedCharacters = row.unresolvedCharacters as string[];
        const projections = row.projections as Record<string, unknown>[];
        return {
          ...cleanRow,
          projectionStatus: unresolvedCharacters.length
            ? projections.length
              ? 'partial'
              : 'unresolved'
            : 'current',
          sourceHash,
          sourceBranch: source.version.version_kind,
          derivedFrom: 'provisional-chapter-delta',
          provisional: true,
          settledAt: null,
          projections: projections.map((projection) => ({
            ...projection,
            sourceHash,
            derivedFrom: 'ai',
            reviewStatus: 'PROVISIONAL',
            evidence: (projection.evidence as Record<string, unknown>[]).map(
              (evidence) => ({
                ...evidence,
                sourceHash,
              }),
            ),
          })),
        };
      },
    );
    const current = chapters.find(
      (row) => Number(row.chapter) === input.chapter,
    );
    const comparable = (row: Record<string, unknown> | null | undefined) =>
      row
        ? {
            chapterId: row.chapterId,
            chapterVersionId: row.chapterVersionId,
            sourceHash: row.sourceHash,
            sourceBranch: row.sourceBranch,
            projectionStatus: row.projectionStatus,
            summary: row.summary,
            threads: row.threads,
            worldChanges: row.worldChanges,
            projections: row.projections,
            unresolvedCharacters: row.unresolvedCharacters,
          }
        : null;
    const hasLegacyEventData =
      Object.prototype.hasOwnProperty.call(
        checkpoint ?? {},
        'timelineEvents',
      ) ||
      (Array.isArray(checkpoint?.chapters) &&
        checkpoint.chapters.some(
          (row) =>
            isJsonObject(row) &&
            Object.prototype.hasOwnProperty.call(row, 'timelineEvents'),
        ));
    if (
      isDeepStrictEqual(
        comparable(isJsonObject(point) ? point : null),
        comparable(current),
      ) &&
      !hasLegacyEventData
    )
      return { status: 'unchanged' };
    await this.state.upsert({
      projectId: input.projectId,
      authorId: input.authorId,
      subtype: 'PROVISIONAL_CHAPTER_STATE_TIMELINE',
      title: 'NovelOS Provisional Chapter State Timeline',
      sourceRef:
        '.novelos/state/timeline/provisional-chapter-state-timeline.json',
      contentMd: `Provisional projections through Chapter ${input.chapter}.`,
      contentJson: {
        ...updated,
        chapters,
        settledThroughChapter: null,
        sourceBranch: 'PROVISIONAL',
      },
    });
    const status = current?.projectionStatus;
    return {
      status:
        status === 'current' || status === 'partial' || status === 'unresolved'
          ? status
          : 'unresolved',
      ...(status === 'partial' || status === 'unresolved'
        ? { unresolvedCharacters: current?.unresolvedCharacters as string[] }
        : {}),
    };
  }

  async convergence(
    projectId: string,
    _documents?: ActiveDocuments,
    targetChapter?: number,
    preferredCharacterIds: string[] = [],
    selectedPredecessorVersionId?: string | null,
  ) {
    const activeDocuments = await this.records.listActiveDocuments(projectId);
    const [checkpoint, corrections] = await Promise.all([
      this.state.get(projectId, 'CHAPTER_STATE_TIMELINE'),
      this.state.get(projectId, 'CHAPTER_PROJECTION_CORRECTIONS'),
    ]);
    const currentCheckpoint = replayAuthorCorrectionsToCloudCheckpoint(
      checkpoint?.contentJson,
      corrections?.contentJson,
      activeDocuments,
    );
    const progress = deriveAiWorldStateConvergence(
      settledChapterProgress(activeDocuments),
      currentCheckpoint,
    );
    if (!targetChapter) return progress;
    const previousChapterWorldState = chapterWorldStateBeforeChapter(
      currentCheckpoint,
      activeDocuments,
      targetChapter,
    );
    const knownCharacterStates = knownCharacterProjectionsBeforeChapter(
      currentCheckpoint,
      activeDocuments,
      targetChapter,
      preferredCharacterIds,
    );
    const selectedPredecessorVersionDiffers =
      selectedPredecessorVersionId !== undefined &&
      previousChapterWorldState.status === 'current' &&
      previousChapterWorldState.chapterVersionId !==
        selectedPredecessorVersionId;
    // A version mismatch is provenance information, not invalidation. The last
    // confirmed checkpoint remains the writing context until an explicit refresh.
    const selectedKnownCharacterStates = knownCharacterStates;
    const provisionalChapterWorldState =
      previousChapterWorldState.status === 'unavailable' ||
      knownCharacterStates.status === 'unavailable' ||
      selectedPredecessorVersionDiffers
        ? await this.provisionalBeforeChapter(
            projectId,
            targetChapter,
            activeDocuments,
            currentCheckpoint,
            progress.settledThroughChapter,
          )
        : null;
    if (selectedKnownCharacterStates.status !== 'unavailable')
      return {
        ...progress,
        knownCharacterStates: selectedKnownCharacterStates,
        previousChapterWorldState,
        ...(selectedPredecessorVersionDiffers
          ? { selectedPredecessorVersionDiffers: true }
          : {}),
        ...(provisionalChapterWorldState
          ? { provisionalChapterWorldState }
          : {}),
      };
    const first = selectedKnownCharacterStates.firstUnsettledChapter!;
    return {
      ...progress,
      converged: false,
      settledThroughChapter: Math.min(
        progress.settledThroughChapter,
        first - 1,
      ),
      firstUnsettledChapter: Math.min(
        progress.firstUnsettledChapter ?? first,
        first,
      ),
      unsettledApprovedChapters: [
        ...new Set([...progress.unsettledApprovedChapters, first]),
      ].sort((a, b) => a - b),
      knownCharacterStates: selectedKnownCharacterStates,
      previousChapterWorldState,
      ...(selectedPredecessorVersionDiffers
        ? { selectedPredecessorVersionDiffers: true }
        : {}),
      ...(provisionalChapterWorldState ? { provisionalChapterWorldState } : {}),
    };
  }

  private async provisionalBeforeChapter(
    projectId: string,
    targetChapter: number,
    documents: ActiveDocuments,
    checkpoint: Record<string, unknown> | null | undefined,
    settledThroughChapter: number,
  ) {
    const owners = await this.records.listChapterOwners(projectId);
    const byNumber = new Map<number, typeof owners>();
    for (const owner of owners) {
      const explicit = Number(owner.metadata_json?.chapterNumber);
      const number =
        Number.isSafeInteger(explicit) && explicit > 0
          ? explicit
          : ([
              owner.metadata_json?.sourcePath,
              owner.metadata_json?.externalId,
              owner.slug,
            ]
              .map((value) =>
                typeof value === 'string' ? storyChapterNumber(value) : null,
              )
              .find((value) => value !== null) ?? null);
      if (number === null || number >= targetChapter) continue;
      const rows = byNumber.get(number) ?? [];
      rows.push(owner);
      byNumber.set(number, rows);
    }
    const sources: ProvisionalChapterSource[] = [];
    for (let number = 1; number < targetChapter; number += 1) {
      const matches = byNumber.get(number) ?? [];
      if (matches.length !== 1) {
        if (matches.length > 1) {
          sources.push(
            ...matches.map((owner) => ({
              chapterNumber: number,
              documentId: owner.id,
              versionId: '',
              branch: 'RAW' as const,
              contentJson: null,
            })),
          );
        }
        break;
      }
      const selected = await this.records.getCreativeChapter(
        projectId,
        matches[0].id,
      );
      if (!selected) break;
      sources.push({
        chapterNumber: number,
        documentId: selected.document.id,
        versionId: selected.version.id,
        branch: selected.source.branch,
        contentJson: selected.version.content_json,
        contentMd: selected.version.content_md,
      });
    }
    const checkpointPoints = Array.isArray(checkpoint?.chapters)
      ? checkpoint.chapters.filter(isJsonObject)
      : [];
    let settledPrefix = 0;
    for (
      let number = 1;
      number <= Math.min(settledThroughChapter, targetChapter - 2);
      number += 1
    ) {
      const selected = sources.filter((row) => row.chapterNumber === number);
      const points = checkpointPoints.filter(
        (point) => Number(point.chapter) === number,
      );
      if (
        selected.length !== 1 ||
        points.length !== 1 ||
        points[0].projectionStatus !== 'current' ||
        points[0].chapterId !== selected[0].documentId ||
        points[0].chapterVersionId !== selected[0].versionId
      )
        break;
      settledPrefix = number;
    }
    const candidate = settledPrefix
      ? chapterWorldStateBeforeChapter(checkpoint, documents, settledPrefix + 1)
      : null;
    const settledBase = candidate?.status === 'current' ? candidate : undefined;
    return replayProvisionalChapterWorldState(
      sources,
      targetChapter,
      documents,
      settledBase,
    );
  }

  async assertAiCanWriteChapter(projectId: string, targetChapter: number) {
    const documents = await this.records.listActiveDocuments(projectId);
    const [checkpoint, corrections] = await Promise.all([
      this.state.get(projectId, 'CHAPTER_STATE_TIMELINE'),
      this.state.get(projectId, 'CHAPTER_PROJECTION_CORRECTIONS'),
    ]);
    const currentCheckpoint = replayAuthorCorrectionsToCloudCheckpoint(
      checkpoint?.contentJson,
      corrections?.contentJson,
      documents,
    );
    const priorChapters = settledChapterProgress(documents).filter(
      (row) => row.chapter < targetChapter,
    );
    const convergence = deriveAiWorldStateConvergence(
      priorChapters,
      currentCheckpoint,
    );
    const continuity = knownCharacterProjectionsBeforeChapter(
      currentCheckpoint,
      documents,
      targetChapter,
    );
    const predecessorState = chapterWorldStateBeforeChapter(
      currentCheckpoint,
      documents,
      targetChapter,
    );
    const predecessorOwners =
      targetChapter > 1
        ? await this.records.findChapterOwners(projectId, targetChapter - 1)
        : [];
    const predecessor =
      predecessorOwners.length === 1
        ? await this.records.getCreativeChapter(
            projectId,
            predecessorOwners[0].id,
          )
        : null;
    const predecessorIsProvisional =
      predecessor?.source.branch === 'RAW' ||
      predecessor?.source.branch === 'EDIT';
    const sourceMismatch =
      targetChapter > 1 &&
      (!predecessor ||
        predecessorState.status !== 'current' ||
        predecessorIsProvisional);
    const provisional =
      sourceMismatch ||
      !convergence.converged ||
      (targetChapter > 1 &&
        (continuity.status === 'unavailable' ||
          predecessorState.status === 'unavailable'));
    return {
      status: provisional ? ('PROVISIONAL' as const) : ('CURRENT' as const),
      provisional,
      targetChapter,
      settledThroughChapter: Math.min(
        convergence.settledThroughChapter,
        (continuity.firstUnsettledChapter ?? targetChapter) - 1,
      ),
      unsettledApprovedChapters: [
        ...new Set([
          ...convergence.unsettledApprovedChapters,
          ...(continuity.firstUnsettledChapter
            ? [continuity.firstUnsettledChapter]
            : []),
        ]),
      ].sort((a, b) => a - b),
      predecessorState: predecessorState.status,
      predecessorSourceBranch: predecessor?.source.branch ?? null,
      predecessorSourceVersionId: predecessor?.version.id ?? null,
      predecessorReason:
        'reason' in predecessorState
          ? predecessorState.reason
          : sourceMismatch
            ? predecessorOwners.length > 1
              ? 'PREVIOUS_CHAPTER_AMBIGUOUS'
              : 'PREVIOUS_CHAPTER_SOURCE_STATE_UNAVAILABLE'
            : null,
    };
  }

  async settle(
    projectRef: string,
    principal: AuthorAutomationPrincipal,
    idempotencyKey: string,
    dto: SettleChapterWorldStateDto,
  ) {
    if (!idempotencyKey.trim() || idempotencyKey.length > 200) {
      throw storyError(
        'VALIDATION_ERROR',
        'Idempotency-Key header is required and must be <= 200 characters',
      );
    }
    const project = await this.projects.resolve(projectRef);
    if (principal.projectId !== project.id) {
      throw storyError(
        'PROJECT_SCOPE_DENIED',
        'Author automation cannot settle another project',
      );
    }
    const claim = await this.projects.claimIdempotency(
      project.id,
      idempotencyKey,
      'settleChapterWorldState',
    );
    if (!claim.claimed) {
      if (claim.response !== null) return claim.response;
      throw storyError(
        'VERSION_CONFLICT',
        'A settlement with this Idempotency-Key is already in progress',
      );
    }
    try {
      this.requireKnowledgeVersion(
        project.active_knowledge_version,
        dto.knowledgeVersion,
      );
      const delta = requireWorldDelta(dto.worldDelta);
      const documents = await this.records.listActiveDocuments(project.id);
      const chapter = findSettledChapter(documents, dto.chapterId);
      if (!chapter) {
        throw storyError(
          'NOT_FOUND',
          'Active or latest RAW chapter was not found for world-state settlement',
          { chapterId: dto.chapterId },
        );
      }
      if (chapter.version.id !== dto.chapterVersionId) {
        throw storyError(
          'STALE_PROPOSAL',
          'World-state settlement targets a stale chapter version',
          {
            expectedChapterVersionId: chapter.version.id,
            receivedChapterVersionId: dto.chapterVersionId,
          },
        );
      }
      const settled = await this.settleResolved({
        projectId: project.id,
        authorId: principal.userId,
        chapter,
        delta,
        source: 'GPT_BACKFILL',
        refreshExistingTimeline: dto.refreshExistingTimeline === true,
      });
      // The settled chapter number is part of the settle result so the MCP
      // handler can re-read this chapter's timeline point and derive its
      // projection nodes without a second chapter lookup. Stored with the
      // idempotent response, so replays carry it too.
      const result = {
        ...settled,
        chapter: chapterNumber(chapter.document.metadata_json),
      };
      await this.projects.completeIdempotency(
        project.id,
        idempotencyKey,
        result,
      );
      return result;
    } catch (error) {
      await this.projects.releaseIdempotency(project.id, idempotencyKey);
      throw error;
    }
  }

  async settleApprovedChapterFromStoredDelta(input: {
    projectId: string;
    authorId: string;
    chapter: ActiveChapter;
  }) {
    const rawDelta = input.chapter.version.content_json?.aiWorldDelta;
    const delta = normalizeChapterWorldDelta(
      isJsonObject(rawDelta) ? rawDelta : undefined,
    );
    if (!delta) {
      return {
        settled: false,
        reason: 'AI_WORLD_DELTA_MISSING',
        authorActionBlocked: false,
      };
    }
    return this.settleResolved({
      projectId: input.projectId,
      authorId: input.authorId,
      chapter: input.chapter,
      delta,
      source: 'AI_CHAPTER_APPROVAL',
    });
  }

  async settleApprovedThroughChapterFromStoredDeltas(input: {
    projectId: string;
    authorId: string;
    chapter: ActiveChapter;
  }) {
    const targetChapter = chapterNumber(input.chapter.document.metadata_json);
    if (!Number.isInteger(targetChapter) || targetChapter <= 0) {
      throw storyError(
        'VALIDATION_ERROR',
        'Chapter number is missing from active chapter metadata',
      );
    }

    let settledCount = 0;
    while (true) {
      const documents = await this.records.listActiveDocuments(input.projectId);
      const [checkpoint, corrections] = await Promise.all([
        this.state.get(input.projectId, 'CHAPTER_STATE_TIMELINE'),
        this.state.get(input.projectId, 'CHAPTER_PROJECTION_CORRECTIONS'),
      ]);
      const currentCheckpoint = replayAuthorCorrectionsToCloudCheckpoint(
        checkpoint?.contentJson,
        corrections?.contentJson,
        documents,
      );
      const convergence = deriveAiWorldStateConvergence(
        settledChapterProgress(documents),
        currentCheckpoint,
      );
      const firstUnsettledChapter = convergence.firstUnsettledChapter;

      if (
        firstUnsettledChapter === null ||
        firstUnsettledChapter > targetChapter
      ) {
        return {
          settled: true,
          alreadySettled: settledCount === 0,
          settledCount,
          settledThroughChapter: convergence.settledThroughChapter,
        };
      }

      const chapter =
        documents.find(
          ({ document, version }) =>
            isCurrentSettledChapterManuscript(document, version) &&
            chapterNumber(document.metadata_json) === firstUnsettledChapter,
        ) ?? null;
      if (!chapter) {
        throw storyError(
          'NOT_FOUND',
          'Approved chapter required for world-state catch-up was not found',
          { chapter: firstUnsettledChapter },
        );
      }

      const rawDelta = chapter.version.content_json?.aiWorldDelta;
      const delta = normalizeChapterWorldDelta(
        isJsonObject(rawDelta) ? rawDelta : undefined,
      );
      if (!delta) {
        return {
          settled: false,
          reason: 'AI_WORLD_DELTA_MISSING',
          blockedAtChapter: firstUnsettledChapter,
          settledThroughChapter: convergence.settledThroughChapter,
          authorActionBlocked: false,
          nextAction: 'settleChapterWorldState',
        };
      }

      await this.settleResolved({
        projectId: input.projectId,
        authorId: input.authorId,
        chapter,
        delta,
        source: 'AI_CHAPTER_APPROVAL',
      });
      settledCount += 1;
    }
  }

  private async settleResolved(input: {
    projectId: string;
    authorId: string;
    chapter: ActiveChapter;
    delta: ChapterWorldDelta;
    source: 'GPT_BACKFILL' | 'AI_CHAPTER_APPROVAL';
    refreshExistingTimeline?: boolean;
  }) {
    const targetChapter = chapterNumber(input.chapter.document.metadata_json);
    if (!Number.isInteger(targetChapter) || targetChapter <= 0) {
      throw storyError(
        'VALIDATION_ERROR',
        'Chapter number is missing from active chapter metadata',
      );
    }
    const [documents, characterEntities] = await Promise.all([
      this.records.listActiveDocuments(input.projectId),
      this.records.listActiveEntities(input.projectId, undefined, undefined, [
        'CHARACTER',
        'CHARACTER_REFERENCE',
      ]),
    ]);
    const selectedChapter = documents.find(
      ({ document, version }) =>
        document.id === input.chapter.document.id &&
        isCurrentSettledChapterManuscript(document, version),
    );
    if (selectedChapter?.version.id !== input.chapter.version.id) {
      throw storyError(
        'STALE_PROPOSAL',
        'World-state settlement targets a stale chapter version',
        {
          expectedChapterVersionId: selectedChapter?.version.id ?? null,
          receivedChapterVersionId: input.chapter.version.id,
        },
      );
    }
    const [checkpoint, characters, corrections] = await Promise.all([
      this.state.get(input.projectId, 'CHAPTER_STATE_TIMELINE'),
      this.state.get(input.projectId, 'CHARACTER_STATE'),
      this.state.get(input.projectId, 'CHAPTER_PROJECTION_CORRECTIONS'),
    ]);
    const currentCheckpoint = replayAuthorCorrectionsToCloudCheckpoint(
      checkpoint?.contentJson,
      corrections?.contentJson,
      documents,
    );
    const convergence = deriveAiWorldStateConvergence(
      settledChapterProgress(documents),
      currentCheckpoint,
    );
    const existingPoint = (
      Array.isArray(currentCheckpoint?.chapters)
        ? currentCheckpoint.chapters.filter(isJsonObject)
        : []
    ).find((point) => Number(point.chapter) === targetChapter);
    const sourceHash = createHash('sha256')
      .update(input.chapter.version.content_md ?? '')
      .digest('hex');
    const exactSourceAlreadyRefreshed = Boolean(
      existingPoint &&
      existingPoint.chapterId === input.chapter.document.id &&
      existingPoint.chapterVersionId === input.chapter.version.id &&
      existingPoint.sourceHash === sourceHash &&
      existingPoint.projectionStatus === 'current',
    );
    const pendingPoint = existingPoint;
    const hasUnresolvedCorrections =
      Array.isArray(pendingPoint?.unresolvedCorrections) &&
      pendingPoint.unresolvedCorrections.length > 0;
    const existingPointIsCurrent =
      exactSourceAlreadyRefreshed &&
      !convergence.unsettledApprovedChapters.includes(targetChapter);
    if (input.refreshExistingTimeline) {
      if (input.source !== 'GPT_BACKFILL' || !existingPoint) {
        throw storyError(
          'NOT_FOUND',
          'Explicit Timeline refresh requires an existing confirmed checkpoint for this chapter',
          { chapter: targetChapter, nextAction: 'buildWorldTimelineIfMissing' },
        );
      }
      const earlierMissing = convergence.unsettledApprovedChapters.filter(
        (chapter) => chapter < targetChapter,
      );
      if (earlierMissing.length) {
        throw storyError(
          'AI_WORLD_STATE_NOT_SETTLED',
          'Earlier chapters need confirmed Timeline checkpoints before this chapter can be refreshed',
          {
            chapter: targetChapter,
            earlierMissing,
            authorActionBlocked: false,
          },
        );
      }
    } else if (
      existingPoint &&
      existingPointIsCurrent &&
      !hasUnresolvedCorrections
    ) {
      return {
        settled: true,
        alreadySettled: true,
        skippedExistingTimeline: true,
        settledThroughChapter: convergence.settledThroughChapter,
        timelineSourceVersionId: existingPoint.chapterVersionId ?? null,
        timelineSourceHash: existingPoint.sourceHash ?? null,
      };
    }
    if (
      input.refreshExistingTimeline &&
      existingPointIsCurrent &&
      !hasUnresolvedCorrections
    ) {
      return {
        settled: true,
        alreadySettled: true,
        refreshed: false,
        settledThroughChapter: convergence.settledThroughChapter,
      };
    }
    if (
      !input.refreshExistingTimeline &&
      convergence.firstUnsettledChapter !== targetChapter
    ) {
      throw storyError(
        'AI_WORLD_STATE_NOT_SETTLED',
        'World-state settlement must advance approved chapters in order',
        {
          requestedChapter: targetChapter,
          firstUnsettledChapter: convergence.firstUnsettledChapter,
          settledThroughChapter: convergence.settledThroughChapter,
          authorActionBlocked: false,
        },
      );
    }

    if (hasUnresolvedCorrections) {
      throw storyError(
        'AI_WORLD_STATE_NOT_SETTLED',
        'Author projection corrections need review before this chapter can be settled',
        {
          chapter: targetChapter,
          unresolvedCorrections: pendingPoint.unresolvedCorrections,
          nextAction: 'reviewAuthorProjectionCorrection',
          authorDirectWritingBlocked: false,
        },
      );
    }

    const now = new Date().toISOString();
    const settledCharacters = mergeCharacterSnapshot(
      priorCharacterSnapshot(
        currentCheckpoint,
        characters?.contentJson,
        targetChapter,
      ),
      targetChapter,
      input.delta,
      now,
      documents,
      characterEntities,
    );
    const preview = mergeChapterTimeline(
      currentCheckpoint,
      input.chapter,
      targetChapter,
      input.delta,
      settledCharacters,
      input.source,
      'pending',
      now,
      documents,
      input.projectId,
      characterEntities,
      // Re-settling a changed chapter (not only an explicit refresh)
      // invalidates downstream checkpoints built on the old prose.
      true,
    );
    const previewPoint = (preview.chapters as Record<string, unknown>[]).find(
      (row) => Number(row.chapter) === targetChapter,
    );
    if (previewPoint?.projectionStatus === 'failed') {
      throw storyError(
        'VALIDATION_ERROR',
        'Character projections need resolvable profiles and evidence from the current chapter prose',
        {
          chapter: targetChapter,
          chapterVersionId: input.chapter.version.id,
          unresolvedCharacters: previewPoint.unresolvedCharacters,
          authorDirectWritingBlocked: false,
        },
      );
    }
    const correctionApplied = applyAuthorProjectionCorrections({
      chapter: targetChapter,
      sourceHash:
        typeof input.chapter.version.content_json?.timelineSourceHash ===
        'string'
          ? input.chapter.version.content_json.timelineSourceHash
          : '',
      projections: Array.isArray(previewPoint?.projections)
        ? (previewPoint.projections as Record<string, any>[])
        : [],
      characters: Object.fromEntries(
        settledCharacters
          .filter((row) => typeof row.name === 'string')
          .map(({ name, ...state }) => [String(name), state]),
      ),
      projectionStatus:
        typeof previewPoint?.projectionStatus === 'string'
          ? previewPoint.projectionStatus
          : 'missing',
      document: corrections?.contentJson
        ? {
            revisions: Array.isArray(corrections.contentJson.revisions)
              ? corrections.contentJson.revisions
              : [],
          }
        : null,
    });
    if (
      correctionApplied.projectionStatus !== 'current' ||
      correctionApplied.unresolvedCorrections.length
    ) {
      throw storyError(
        'AI_WORLD_STATE_NOT_SETTLED',
        'Author projection corrections need review against the current chapter prose',
        {
          chapter: targetChapter,
          unresolvedCorrections: correctionApplied.unresolvedCorrections,
          nextAction: 'reviewAuthorProjectionCorrection',
          authorDirectWritingBlocked: false,
        },
      );
    }
    const correctedCharacters = Object.entries(
      correctionApplied.characters,
    ).map(([name, state]) => ({ name, ...state }));
    const correctedTimeline = {
      ...preview,
      chapters: (preview.chapters as Record<string, unknown>[]).map((point) =>
        Number(point.chapter) === targetChapter
          ? {
              ...point,
              projections: correctionApplied.projections,
              projectionStatus: correctionApplied.projectionStatus,
              unresolvedCorrections: correctionApplied.unresolvedCorrections,
              characters: correctedCharacters,
            }
          : point,
      ),
    };
    const checkpointChapters = Array.isArray(correctedTimeline.chapters)
      ? correctedTimeline.chapters.filter(isJsonObject)
      : [];
    const latestCheckpointPoint = [...checkpointChapters]
      .sort((left, right) => Number(left.chapter) - Number(right.chapter))
      .at(-1);
    const latestCharacters =
      latestCheckpointPoint && Array.isArray(latestCheckpointPoint.characters)
        ? latestCheckpointPoint.characters.filter(isJsonObject)
        : correctedCharacters;
    const latestCheckpointChapter = Math.max(
      targetChapter,
      ...checkpointChapters.map((point) => Number(point.chapter ?? 0)),
    );
    await this.state.upsert({
      projectId: input.projectId,
      authorId: input.authorId,
      subtype: 'CHARACTER_STATE',
      title: 'NovelOS Character State',
      sourceRef: '.novelos/state/characters/characters.json',
      contentMd: `Derived character state available through Chapter ${latestCheckpointChapter}.`,
      contentJson: {
        schemaVersion: '1.0',
        generatedAt: now,
        syncedThroughChapter: latestCheckpointChapter,
        characters: latestCharacters,
      },
    });

    const knowledgeVersion = await this.projects.issueKnowledgeVersion(
      input.projectId,
      `ai-world-state-settlement:chapter-${targetChapter}`,
    );
    await this.state.upsert({
      projectId: input.projectId,
      authorId: input.authorId,
      subtype: 'CHAPTER_STATE_TIMELINE',
      title: 'NovelOS Chapter State Timeline',
      sourceRef: '.novelos/state/timeline/chapter-state-timeline.json',
      contentMd: `Chapter ${targetChapter} world state settled from approved prose.`,
      contentJson: {
        ...correctedTimeline,
        sourceKnowledgeVersion: formatKnowledgeVersion(knowledgeVersion),
      },
    });
    await this.projects.auditGpt(
      input.projectId,
      'story.gpt.world-state.settle',
      'DOCUMENT',
      input.chapter.document.id,
      {
        chapter: targetChapter,
        chapterVersionId: input.chapter.version.id,
        source: input.source,
        settledThroughChapter: targetChapter,
        knowledgeVersion: formatKnowledgeVersion(knowledgeVersion),
      },
    );
    return {
      settled: true,
      alreadySettled: false,
      settledThroughChapter: targetChapter,
      knowledgeVersion: formatKnowledgeVersion(knowledgeVersion),
    };
  }

  private requireKnowledgeVersion(current: number, supplied: string) {
    const parsed = parseKnowledgeVersion(supplied);
    if (parsed !== current) {
      throw storyError(
        'KNOWLEDGE_VERSION_MISMATCH',
        'Story knowledge changed before world-state settlement',
        { expected: formatKnowledgeVersion(current), received: supplied },
      );
    }
  }
}
