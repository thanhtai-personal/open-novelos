import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';

export async function runIdempotent<T>(
  projects: StoryProjectDataAccess,
  projectRef: string,
  key: string,
  operation: string,
  action: (
    project: Awaited<ReturnType<StoryProjectDataAccess['resolve']>>,
  ) => Promise<T>,
): Promise<T> {
  if (!key.trim() || key.length > 200)
    throw storyError(
      'VALIDATION_ERROR',
      'Idempotency-Key header is required and must be <= 200 characters',
    );
  const project = await projects.resolve(projectRef);
  const claim = await projects.claimIdempotency(project.id, key, operation);
  if (!claim.claimed) {
    if (claim.response !== null) return claim.response as T;
    throw storyError(
      'VERSION_CONFLICT',
      'A request with this Idempotency-Key is already in progress',
    );
  }
  try {
    const response = await action(project);
    await projects.completeIdempotency(project.id, key, response);
    return response;
  } catch (error) {
    await projects.releaseIdempotency(project.id, key);
    throw error;
  }
}

export async function auditProposal(
  projects: StoryProjectDataAccess,
  projectId: string,
  kind: string,
  result: Record<string, unknown>,
): Promise<void> {
  const targetId =
    typeof result.documentId === 'string'
      ? result.documentId
      : typeof result.entityId === 'string'
        ? result.entityId
        : typeof result.ideaId === 'string'
          ? result.ideaId
          : typeof result.motifId === 'string'
            ? result.motifId
            : null;
  await projects.auditGpt(
    projectId,
    `story.gpt.${kind}.create`,
    'PROPOSAL',
    targetId,
    result,
  );
}
