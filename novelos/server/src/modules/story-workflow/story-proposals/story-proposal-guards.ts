import { parseKnowledgeVersion } from '@server/root/modules/story-workflow/knowledge-version.util';
import { storyChapterNumber } from '@server/root/modules/story-workflow/story-content-visibility.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';

export function requireCurrentKnowledge(
  current: number,
  supplied: string,
): number {
  const parsed = parseKnowledgeVersion(supplied);
  if (parsed !== current)
    throw storyError(
      'KNOWLEDGE_VERSION_MISMATCH',
      'Story knowledge changed after GPT prepared its context',
      { expected: `kv_${current}`, received: supplied },
    );
  return parsed;
}

export function assertCurrentBase(
  currentBaseVersionId: string | null,
  currentOwnerRevision: number | null,
  suppliedBaseVersionId: string | undefined,
  suppliedOwnerRevision: number | undefined,
): void {
  if (currentBaseVersionId !== (suppliedBaseVersionId ?? null)) {
    throw storyError(
      'STALE_PROPOSAL',
      'Proposal base version does not match the current active version',
      {
        expectedBaseVersionId: currentBaseVersionId,
        receivedBaseVersionId: suppliedBaseVersionId ?? null,
      },
    );
  }
  if (currentBaseVersionId && currentOwnerRevision !== suppliedOwnerRevision) {
    throw storyError(
      'STALE_PROPOSAL',
      'Proposal owner revision does not match the current active data',
      {
        expectedBaseOwnerRevision: currentOwnerRevision,
        receivedBaseOwnerRevision: suppliedOwnerRevision ?? null,
      },
    );
  }
}

export function entityReviewType(entityType: string): string {
  const normalized = entityType.toUpperCase();
  if (normalized === 'CHARACTER') return 'CHARACTER_PROPOSAL';
  if (['WORLD', 'LOCATION', 'FACTION', 'ARTIFACT'].includes(normalized))
    return 'WORLD_PROPOSAL';
  return 'CANON_PROPOSAL';
}

export function chapterNumber(chapterId: string): number | null {
  return storyChapterNumber(chapterId);
}

export function metadataString(
  metadata: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
