import { validateAiProseReview } from '@server/root/modules/story-workflow/ai-prose-review.policy';
import type { ChapterWorldDelta } from '@server/root/modules/story-workflow/ai-world-state.policy';
import { chapterWorldDeltaEvidenceIssues } from '@server/root/modules/story-workflow/ai-world-state.policy';
import type { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { createHash } from 'node:crypto';
import type { verifiedReverseEvidence } from './story-outline-verify';
import type { chapterNumber } from './story-proposal-guards';

export type OutlineProposalWarning = {
  code: string;
  severity: 'WARNING' | 'ADVISORY';
  message: string;
  requiredNextAction: string;
  details?: Record<string, unknown>;
};

export function slugify(value: string, fallback = `story-${Date.now()}`): string {
  const slug = value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}


export function chapterDraftSlug(chapterNumber: number, title: string): string {
  // An author may already include "Chương 1 —" in the display title.
  // Remove that prefix only when it names the same chapter.
  const normalizedTitle = title.trim().replace(
    /^(?:chương|chuong|chapter)\s*0*(\d{1,6})(?:\s*[-–—:.]\s*|\s+|$)/iu,
    (prefix, value: string) =>
      Number(value) === chapterNumber ? '' : prefix,
  );
  const titlePart = slugify(normalizedTitle, 'chua-co-tieu-de');
  return `chuong-${chapterNumber}-${titlePart}`;
}


export function resultId(
  result: Record<string, unknown>,
  key: 'versionId' | 'ideaId' | 'motifId',
): string {
  const value = result[key];
  if (typeof value !== 'string')
    throw storyError('VALIDATION_ERROR', `Database result is missing ${key}`);
  return value;
}


export type OutlineOwnerSnapshot = {
  ownerId: string;
  baseVersionId: string;
  baseOwnerRevision: number;
};

export type ActiveDocumentRows = Awaited<
  ReturnType<StoryRecordsDataAccess['listActiveDocuments']>
>;

export type AiReadSession = {
  chatSessionHash: string;
  oauthClientId: string;
  userId?: string;
};


export function outlineUnitStableIds(
  contentJson: Record<string, unknown> | null | undefined,
): string[] {
  return Array.isArray(contentJson?.outlineUnits)
    ? contentJson.outlineUnits
        .map((unit) => objectRecord(unit)?.stableId)
        .filter((id): id is string => typeof id === 'string')
    : [];
}


export function outlineSkillValidationContext(
  documentType: string,
  contentJson: Record<string, unknown> | null | undefined,
) {
  return {
    documentType,
    resolutionLevel: Number(contentJson?.resolutionLevel),
    units: Array.isArray(contentJson?.outlineUnits)
      ? contentJson.outlineUnits.filter(
          (unit): unit is Record<string, unknown> =>
            Boolean(objectRecord(unit)),
        )
      : [],
  };
}


export function assertWorldDeltaEvidence(
  contentMd: string,
  delta: ChapterWorldDelta | null,
) {
  if (!delta) return;
  const issues = chapterWorldDeltaEvidenceIssues(delta, contentMd);
  if (issues.length > 0) {
    throw storyError(
      'VALIDATION_ERROR',
      'Supplied character evidence must quote the final chapter prose exactly.',
      {
        issues,
        requiredNextAction:
          'Replace each invalid worldDelta.characters[].evidence quote with an exact excerpt from contentMd, or omit optional evidence when no quote exists. Do not bypass worldDelta or recreate the chapter.',
      },
    );
  }
}


export function proseReviewFor(
  contentMd: string,
  value: Record<string, unknown> | undefined,
) {
  return {
    ...validateAiProseReview(value, contentMd),
    proseMd5: createHash('md5').update(contentMd, 'utf8').digest('hex'),
  };
}


export function objectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}


export function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}


export function unverifiedOutlineReference(value: unknown): Record<string, unknown> {
  const declaration = objectRecord(value) ?? {};
  // The SQL link capture requires graphSnapshotId. Never carry a caller's
  // snapshot claim through an unresolved reference into graph projection.
  const unverified = { ...declaration };
  delete unverified.graphSnapshotId;
  delete unverified.ownerVersionId;
  delete unverified.ownerRevision;
  return { ...unverified, resolutionState: 'UNVERIFIED' };
}


export function withReverseEvidence(
  data: Record<string, unknown> | undefined,
  evidence: Awaited<
    ReturnType<typeof verifiedReverseEvidence>
  >,
) {
  const { reverseEvidence: _unverified, ...safeData } = data ?? {};
  if (!evidence) return data && _unverified === undefined ? data : safeData;
  return { ...safeData, reverseEvidence: evidence };
}


export function normalizedSourcePath(value: unknown): string {
  return typeof value === 'string'
    ? value
        .split(String.fromCharCode(92))
        .join('/')
        .replace(/^\/+|\/+$/gu, '')
        .toLocaleLowerCase('en-US')
    : '';
}
